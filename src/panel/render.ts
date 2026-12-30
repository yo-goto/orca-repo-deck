import { type MovablePane } from '../core/panel/pane-order';
import { paneLayout } from '../core/panel/panes';
import { themeOf, themeOfClasses } from '../core/panel/place';
import { untrustedShown } from '../core/panel/untrusted';
import { folderKey } from '../core/repo/folds';
import { isReadable } from '../core/repo/summary';

import { hideTip } from '../dom/tooltip';

import { viewBookmarksPane } from './bookmarks-pane';
import { type Child, h } from './dom';
import { viewHeader } from './header';
import { app, paneBody } from './persist';
import { viewReposPane } from './repo-list';
import { viewCommitPane, viewRepoPane } from './repo-pane';
import { isShown } from './shown';
import { splitter } from './splitter';
import { t, S, dispatchQuietly, activeRepos, selectedRepo } from './state';
import { viewUntrustedList } from './untrusted-list';

export const probe = h('div', { style: 'display:none' });

const isTextField = (el: unknown): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

/** Without the class of Orca (the preview), the luminance of the background tells. */
const inferredTheme = (): 'dark' | 'light' | undefined => {
  probe.style.background = 'var(--orca-background)'; // the body uses color-mix: the computed value is not a plain rgb()
  return themeOf(getComputedStyle(probe).backgroundColor);
};

/** Tells the frame whether the theme is dark or light (scrollbars, selects and checkboxes of the system). */
export const applyColorScheme = (): void => {
  const root = document.documentElement;
  const theme = themeOfClasses([...root.classList]) ?? inferredTheme();
  if (!theme || root.dataset.theme === theme) return; // avoids re-triggering the observer below
  root.style.colorScheme = theme;
  root.dataset.theme = theme;
};

const present = (parts: readonly Child[]): (Node | string)[] =>
  parts.filter((c): c is Node | string => c !== false && c !== undefined && c !== '');

const viewPanes = (): HTMLElement => {
  const repo = selectedRepo();
  const commit =
    repo && isReadable(repo) && S.tab === 'graph' && S.graph?.commit
      ? { repo, graph: S.graph, open: S.graph.commit }
      : undefined;
  const layout = paneLayout({
    order: S.paneOrder,
    closed: S.closed,
    hasRepo: repo !== undefined,
    hasCommit: commit !== undefined,
    reposR: S.reposR,
    bookmarksR: S.bookmarksR,
    paneR: S.paneR,
  });
  const panes = h('div', { class: 'panes' });
  const shareSplitter = (pref: 'reposR' | 'bookmarksR', pane: HTMLElement, placement: 'above' | 'below'): HTMLElement =>
    splitter({
      pref,
      pane,
      placement,
      total: () => panes.clientHeight,
      resize: () => {
        pane.style.maxHeight = `${S[pref] * 100}%`;
      },
    });
  const fitPane = (id: 'repos' | 'bookmarks', pane: HTMLElement): readonly HTMLElement[] => {
    const placement = layout.splitters[id];
    if (placement === undefined) return [pane];
    const bar = shareSplitter(id === 'repos' ? 'reposR' : 'bookmarksR', pane, placement);
    return placement === 'above' ? [bar, pane] : [pane, bar];
  };
  const repoAndCommitPanes = (): readonly HTMLElement[] => {
    if (!repo || !layout.repo) return [h('div', { class: 'muted pick-hint' }, t('pickRepo'))];
    const repoPane = viewRepoPane(repo, layout.repo);
    if (!commit || !layout.commit) return [repoPane];
    const commitPane = viewCommitPane(commit, layout.commit);
    if (!layout.commitSplitter) return [repoPane, commitPane];
    const bar = splitter({
      pref: 'paneR',
      pane: repoPane,
      placement: 'below',
      total: () => repoPane.offsetHeight + commitPane.offsetHeight,
      resize: () => {
        repoPane.style.flex = `${S.paneR} 1 0`;
        commitPane.style.flex = `${1 - S.paneR} 1 0`;
      },
    });
    return [repoPane, bar, commitPane];
  };
  const parts: Readonly<Record<MovablePane, () => readonly HTMLElement[]>> = {
    repos: () => fitPane('repos', viewReposPane(layout.repos)),
    bookmarks: () => fitPane('bookmarks', viewBookmarksPane(layout.bookmarks)),
    repo: repoAndCommitPanes,
  };
  panes.append(...S.paneOrder.flatMap((id) => parts[id]()));
  return panes;
};

type Scrolls = ReadonlyMap<string | undefined, { readonly top: number; readonly left: number }>;

/** A rebuilt scroll container starts at the top: its position is carried over by `data-scroll`. */
const scrollPositions = (): Scrolls =>
  new Map(
    [...app.querySelectorAll<HTMLElement>('[data-scroll]')].map((el) => [
      el.dataset.scroll,
      { top: el.scrollTop, left: el.scrollLeft },
    ]),
  );

/** The row of the revealed file, or the line of the revealed folder, in the Explorer tab. */
const revealedRow = (): HTMLElement | undefined => {
  if (!S.reveal || S.tab !== 'explorer' || S.selected === undefined) return undefined;
  const { file } = S.reveal;
  const folder = file.endsWith('/');
  const key = folder ? folderKey(`${S.selected}:explorer`, file) : `file:${JSON.stringify([S.selected, file])}`;
  const found = [...(paneBody('repo')?.querySelectorAll<HTMLElement>('[data-key], [data-fold]') ?? [])].find(
    (el) => (folder ? el.dataset.fold : el.dataset.key) === key,
  );
  return folder ? (found?.querySelector<HTMLElement>(':scope > summary') ?? undefined) : found;
};

export const draw = (): void => {
  hideTip();
  const scrolls = scrollPositions();
  applyColorScheme();
  const hiddenN = S.repos.length - activeRepos().length;
  if (hiddenN === 0 && S.showHidden) dispatchQuietly({ type: 'showHidden', on: false });
  const header = h('div', { class: 'header' }, ...present(viewHeader()));
  const focused = document.activeElement;
  const keep =
    focused instanceof HTMLElement && app.contains(focused) && focused.dataset.key !== undefined
      ? {
          key: focused.dataset.key,
          // The Bookmarks pane and the Repo pane can list the same file.
          pane: focused.closest<HTMLElement>('[data-pane]')?.dataset.pane,
          start: isTextField(focused) ? (focused.selectionStart ?? undefined) : undefined,
          end: isTextField(focused) ? (focused.selectionEnd ?? undefined) : undefined,
        }
      : undefined;
  app.replaceChildren(header, S.untrustedOpen && untrustedShown(S) ? viewUntrustedList() : viewPanes());
  for (const el of app.querySelectorAll<HTMLElement>('[data-scroll]')) {
    const at = scrolls.get(el.dataset.scroll);
    el.scrollTop = at?.top ?? 0;
    el.scrollLeft = at?.left ?? 0;
  }
  const again =
    keep &&
    [...app.querySelectorAll<HTMLElement>('[data-key]')].find(
      (el) => el.dataset.key === keep.key && el.closest<HTMLElement>('[data-pane]')?.dataset.pane === keep.pane,
    );
  if (keep && again) {
    again.focus({ preventScroll: true });
    if (isTextField(again) && keep.start !== undefined) again.setSelectionRange(keep.start, keep.end ?? keep.start);
  }
  // Restore of the saved scroll: the content grows as the files arrive, so it is applied again until it is done.
  if (S.restoreScroll !== undefined) {
    const body = paneBody('repo');
    if (body) body.scrollTop = S.restoreScroll;
    if (S.files.type !== 'loading') dispatchQuietly({ type: 'restoreScroll', scroll: undefined });
  }
  const revealed = revealedRow();
  revealed?.classList.add('cur');
  // A hidden panel has no layout to scroll: the draw after it is shown does.
  if (revealed && S.reveal?.scroll === true && isShown()) {
    revealed.scrollIntoView({ block: 'center' });
    // The states that arrive with the files can still move the row.
    if (S.files.type !== 'loading') dispatchQuietly({ type: 'revealScrolled' });
  }
  const repos = paneBody('repos');
  if (S.restoreReposScroll !== undefined && repos) {
    repos.scrollTop = S.restoreReposScroll;
    dispatchQuietly({ type: 'reposScrollRestored' });
  }
};
