import { type RepoStatus } from '../protocol/protocol';

import { REPO_FOLDER_BOOKMARK } from '../core/repo/bookmarks';
import { diffTarget, stagedState } from '../core/repo/changes';
import { agentRef, type ExplorerFile } from '../core/repo/explorer';

import { isBookmarked, clickFile, previewDiff, toggleBookmark } from './actions';
import { h, iconBtn, rowBtn } from './dom';
import { entryMenu } from './entry-menu';
import { ignoredMark, stCls, rowIcon, viewStatusLetter } from './file-icons';
import { pathStageBtns } from './stage';
import { t, S, repoChanges } from './state';

export const bookmarkBtn = (repo: RepoStatus, path: string, cls: string): HTMLElement => {
  const on = isBookmarked(repo, path);
  return rowBtn(
    { icon: 'star', title: t(on ? 'tipUnbookmark' : 'tipBookmark'), onclick: () => toggleBookmark(repo, path) },
    on ? 'bm-on' : cls,
  );
};

/** The repo's own folder has no row to carry a star: its button heads the list. */
export const repoFolderBtn = (repo: RepoStatus, compact = false): HTMLElement => {
  const label = t('bookmarkRepoFolder');
  const on = isBookmarked(repo, REPO_FOLDER_BOOKMARK);
  const b = iconBtn({
    icon: 'star',
    title: label,
    ...(compact ? { active: on } : {}),
    onclick: () => toggleBookmark(repo, REPO_FOLDER_BOOKMARK),
  });
  b.classList.add('repo-folder-bm');
  if (!compact) {
    b.setAttribute('aria-pressed', String(on));
    b.append(label);
  }
  return b;
};

/** The diff button of a path that has a change: none for a folder or an unchanged file. */
export const diffBtns = (repo: RepoStatus, path: string): HTMLElement[] => {
  const change = diffTarget(repoChanges(repo.path), path);
  if (!change) return [];
  const input = { file: change.path, changeGroup: change.changeGroup };
  return [rowBtn({ icon: 'diff', title: t('tipShowDiff'), onclick: () => void previewDiff(repo, input) }, 'act-btn')];
};

const stagedMark = (repo: string, path: string): HTMLElement | false => {
  const state = stagedState(repoChanges(repo), path);
  if (state === undefined) return false;
  const title = t(state === 'all' ? 'stagedAll' : 'stagedSome');
  return h('span', { class: `staged-mark ${state === 'all' ? 'st-ok' : 'partly'}`, title }, 'S');
};

type RowPlace = {
  /** Shows the folder under the name. */
  readonly withDir?: boolean;
  /** A row of a list of bookmarks. */
  readonly bookmarked?: boolean;
  /** Whether the row has a star: not inside an ignored folder, which a bookmark could not find again. */
  readonly star?: boolean;
};

export const explorerRow = (
  repo: RepoStatus,
  f: ExplorerFile,
  { withDir = false, bookmarked = false, star = true }: RowPlace = {},
): HTMLElement => {
  const cls = f.ignored === true ? 'dim ignored' : f.statusLetter !== undefined ? stCls(f.statusLetter) : '';
  const i = f.path.lastIndexOf('/');
  return h(
    'div',
    {
      class: S.tab === 'explorer' && S.selected === repo.path && S.reveal?.file === f.path ? 'row cur' : 'row',
      'data-key': `file:${JSON.stringify([repo.path, f.path])}`,
      draggable: 'true',
      onclick: () => void clickFile(repo, f),
      oncontextmenu: entryMenu(repo, f.path, {
        ...(bookmarked ? { bookmarkList: true } : {}),
        ...(star ? {} : { noBookmark: true }),
      }),
      ondragstart: (e: DragEvent) => {
        if (!e.dataTransfer) return;
        e.dataTransfer.setData('text/plain', agentRef(S.workspacePath, `${repo.path}/${f.path}`));
        e.dataTransfer.effectAllowed = 'copy';
      },
    },
    h(
      'div',
      { class: 'title frow' },
      rowIcon(f.path, cls),
      h('span', { class: `fname ${cls}` }, f.path.slice(i + 1)),
      ...diffBtns(repo, f.path),
      star && bookmarkBtn(repo, f.path, 'act-btn'),
      ...pathStageBtns(repo, f.path, { cls: 'act-btn' }),
      stagedMark(repo.path, f.path),
      f.statusLetter !== undefined && viewStatusLetter(f.statusLetter),
      f.ignored === true && ignoredMark(),
    ),
    withDir && i >= 0 && h('div', { class: 'desc' }, f.path.slice(0, i)),
  );
};
