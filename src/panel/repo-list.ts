import { type RepoStatus, type SkippedRepo } from '../protocol/protocol';

import { type Key } from '../core/i18n/i18n';
import { PANE_KEYS, type PaneSize } from '../core/panel/panes';
import { repoRowView, type RepoRowLead, type RepoRowStatusLine } from '../core/panel/repo-row';
import {
  reposPaneView,
  type FolderGroupView,
  type RepoNodeView,
  type ReposActions,
  type ReposBody,
} from '../core/panel/repos-pane';

import { folderKey, progressOf } from './action-progress';
import { noticeError } from './actions';
import { attentionButton } from './attention-button';
import { type Child, type IconButton, h, iconBtn, muted, rowBtn, pill, statusClass } from './dom';
import { FOLD_KEYS, foldedKeys, watchPaneHead, type FoldKey } from './header-fit';
import { menuItem, searchBox, viewMenu, type ViewSwitch } from './list-tools';
import { refresh, refreshFolder, select } from './loaders';
import { openPopup } from './menu';
import { viewPane } from './pane';
import { saveView, setPref } from './persist';
import { refreshSplit } from './refresh-split';
import { call } from './rpc';
import { folderDisclosure } from './section';
import { t, S, dispatch, dispatchQuietly, renderNow } from './state';
import { repoTrustButton } from './trust-menu';

export const SKIP_KEYS: Record<SkippedRepo['reason'], Key> = {
  'trust-revoked': 'skipTrustRevoked',
  'outside-trusted': 'skipOutsideTrusted',
  'bad-git': 'skipBadGit',
  'gitdir-outside': 'skipGitdirOutside',
  'risky-config': 'skipRiskyConfig',
  'config-error': 'skipConfigError',
};

const setHidden = (paths: readonly string[], hide: boolean): void => {
  const before = S.selected;
  dispatch({ type: 'hide', paths, hide });
  void orca.storage.set('hidden', [...S.hidden]);
  if (S.selected !== before) saveView();
};

const hideBtn = (paths: readonly string[], hidden: boolean, title: string): HTMLElement =>
  rowBtn({ icon: hidden ? 'eye' : 'eyeOff', title, onclick: () => setHidden(paths, !hidden) }, 'hide-btn');

const repoBookmarkBtn = (path: string): HTMLElement => {
  const on = S.repoBookmarks.has(path);
  const toggle = (): void => {
    dispatch({ type: 'repoBookmark', repo: path });
    void orca.storage.set('repoBookmarks', [...S.repoBookmarks]);
  };
  const title = t(on ? 'tipUnbookmarkRepo' : 'tipBookmarkRepo');
  const b = rowBtn({ icon: 'star', title, onclick: toggle }, on ? 'bm-on' : 'act-btn');
  b.classList.add('repo-mark');
  return b;
};

const repoLead = (lead: RepoRowLead): HTMLElement =>
  lead.type === 'spinner'
    ? h('span', { class: 'spin', title: t(lead.title) })
    : h('span', { class: `dot ${lead.state === 'err' ? 'd-err' : statusClass('d', lead.state)}` });

const repoStatusLine = (statusLine: RepoRowStatusLine): HTMLElement => {
  if (statusLine.type === 'error')
    return h('div', { class: 'desc err-text' }, t('errorPrefix', { msg: statusLine.message }));
  const branch = statusLine.branch.type === 'detached' ? t('detached') : statusLine.branch.name;
  return h(
    'div',
    { class: 'desc frow' },
    h('span', { class: 'mono branch', title: branch }, branch),
    ...statusLine.counts.map((c) => pill(c.label, c.status, t(c.title))),
    statusLine.noUpstream && h('span', { class: 'dim' }, t('noUpstream')),
    statusLine.stash !== undefined && h('span', { class: 'dim' }, `stash ${statusLine.stash}`),
  );
};

const repoRow = (r: RepoStatus, tree = false): HTMLElement => {
  const v = repoRowView(r, tree, S);
  return h(
    'div',
    {
      'data-key': `repo:${r.path}`,
      class: 'row repo' + (v.current ? ' cur' : '') + (v.hidden ? ' hidden' : ''),
      onclick: () => {
        dispatch({ type: 'section', key: PANE_KEYS.repo, closed: false });
        void select(r.path);
      },
    },
    h(
      'div',
      { class: 'title frow' },
      repoLead(v.lead),
      h('span', { class: 'fname', title: v.name.title }, v.name.text),
      v.arrows && h('span', { class: 'arrows', title: v.arrows.upstream }, `↑${v.arrows.ahead} ↓${v.arrows.behind}`),
      repoTrustButton(r),
      repoBookmarkBtn(r.path),
      hideBtn([r.path], v.hidden, t(v.hideTip)),
    ),
    repoStatusLine(v.statusLine),
  );
};

/** The folder of the workspace a name below its root stands for. */
const folderPath = (name: string): string => `${S.root.replace(/[\\/]+$/, '')}/${name}`;

const folderGroupNodes = (g: FolderGroupView): Node[] => [
  ...g.folders.map((f) =>
    folderDisclosure({
      key: f.key,
      title: f.title,
      content: h('div', { class: 'tree' }, ...folderGroupNodes(f.folderGroup)),
      count: f.count,
      countTitle: t('tipFolderRepoCount', { n: f.count, folder: f.hide.folder }),
      // The hide button keeps its room while transparent, so it goes before both numbers, not between them.
      extra: [
        rowBtn(
          {
            icon: 'refresh',
            title: t('tipRefreshFolder'),
            onclick: () => void refreshFolder(folderPath(f.path)),
            progress: progressOf(folderKey(folderPath(f.path))),
          },
          'sum-btn',
        ),
        hideBtn(f.hide.paths, f.hide.hidden, t(f.hide.tip, { n: f.hide.n, folder: f.hide.folder })),
        f.dirty > 0 && pill(String(f.dirty), 'warn', t('sumDirty', { n: f.dirty })),
      ],
    }),
  ),
  ...g.repos.flatMap(repoNodes),
];

const repoNodes = ({ repo, nested }: RepoNodeView): Node[] => [
  repoRow(repo, true),
  ...(nested.repos.length + nested.folders.length === 0
    ? []
    : [h('div', { class: 'tree', 'data-key': `nested:${repo.path}` }, ...folderGroupNodes(nested))]),
];

const viewRepos = (body: ReposBody): HTMLElement => {
  if (body.type === 'no-match') return muted(t('noRepoMatch', { q: body.query }));
  if (body.type === 'no-bookmarked')
    return muted(t(body.changedOnly ? 'noChangedBookmarkedRepos' : 'noBookmarkedRepos'));
  if (body.type === 'empty')
    return h(
      'div',
      { class: 'muted' },
      t(body.reason, { root: body.root }),
      body.trust && h('div', {}, trustBtn(body.trust.path, t('trustFolder', { name: body.trust.name }))),
    );
  return h(
    'div',
    { class: 'list repos' },
    ...(body.type === 'tree' ? folderGroupNodes(body.folderGroup) : body.repos.map((r) => repoRow(r))),
  );
};

const trustDir = async (path: string): Promise<void> => {
  const r = await call('trust.add', { path }, { label: t('lblTrust') });
  if (r && !r.ok) noticeError('lblTrust', r.error);
  await refresh();
};

export const dismissSkipped = (): void => {
  dispatch({ type: 'skippedClose' });
  void orca.storage.set('skipSeen', [...S.skipSeen]);
};

type CountButton = IconButton & { readonly count: number };

/** A header button that shows how many repos it stands for next to its icon. */
const countBtn = ({ count, ...button }: CountButton): HTMLElement => {
  const b = iconBtn(button);
  b.classList.add('count-btn');
  b.append(String(count));
  return b;
};

/** Stays while repos are skipped, so that the dismissed notice can be opened again. */
const toggleSkipped = ({ open }: NonNullable<ReposActions['skipped']>): void => {
  if (open) return dismissSkipped();
  dispatch({ type: 'skippedOpen' });
};

const skippedCounter = (skipped: NonNullable<ReposActions['skipped']>): HTMLElement => {
  const { count, open } = skipped;
  const b = countBtn({
    icon: 'warning',
    title: `${t('skippedCount', { n: count })}: ${t('tipShowSkipped')}`,
    count,
    onclick: () => toggleSkipped(skipped),
  });
  b.classList.add('skip-btn');
  // Not `expanded` of `iconBtn`: the notice opens away from the header, and the button keeps its warning look.
  b.setAttribute('aria-expanded', String(open));
  return b;
};

const toggleHidden = (): void => {
  const before = S.selected;
  dispatch({ type: 'showHidden', on: !S.showHidden });
  if (S.selected !== before) saveView();
};

const hiddenCounter = ({ count, active }: NonNullable<ReposActions['hidden']>): HTMLElement =>
  countBtn({
    icon: 'eyeOff',
    title: `${t('hiddenCount', { n: count })}: ${t('tipShowHidden')}`,
    count,
    active,
    onclick: toggleHidden,
  });

/** What the list shows: the switches of the View menu. Only the tree starts on. */
const repoViewSwitches = (a: ReposActions): readonly ViewSwitch[] => [
  {
    label: t('onlyDirty'),
    checked: a.onlyDirty,
    changed: a.onlyDirty,
    toggle: () => setPref('onlyDirty', !S.onlyDirty),
  },
  {
    label: t('tipBookmarkedOnly'),
    checked: a.reposBookmarked,
    changed: a.reposBookmarked,
    toggle: () => setPref('reposBookmarked', !S.reposBookmarked),
  },
  {
    label: t('tipTree'),
    checked: a.repoView === 'tree',
    changed: a.repoView !== 'tree',
    toggle: () => setPref('repoView', S.repoView === 'tree' ? 'flat' : 'tree'),
  },
];

const SEARCH_ID = 'q-repos';

const openSearch = (): void => {
  dispatch({ type: 'repoSearch', search: { type: 'open', query: '' } });
  renderNow();
  document.getElementById(SEARCH_ID)?.focus();
};

const closeSearch = (): void => {
  dispatch({ type: 'repoSearch', search: { type: 'closed' } });
  renderNow();
  document.querySelector<HTMLElement>('.repo-search-btn')?.focus();
};

const searchToggle = (open: boolean): HTMLElement => {
  const b = iconBtn({
    icon: 'search',
    title: t('tipRepoSearch'),
    expanded: open,
    onclick: open ? closeSearch : openSearch,
  });
  b.classList.add('repo-search-btn');
  return b;
};

const repoSearchRow = (query: string): HTMLElement =>
  h(
    'div',
    { class: 'hstack list-tools' },
    searchBox({
      id: SEARCH_ID,
      query,
      label: t('searchRepos'),
      onQuery: (text, composing) => {
        const change = { type: 'repoSearch', search: { type: 'open', query: text } } as const;
        if (composing) dispatchQuietly(change);
        else dispatch(change);
      },
      onDismiss: closeSearch,
    }),
  );

const folds = (key: FoldKey, button: HTMLElement): HTMLElement => {
  button.dataset.fold = key;
  return button;
};

const plainMenuItem = (label: string, run: () => void, close: () => void): HTMLElement =>
  h(
    'button',
    {
      class: 'menu-item',
      role: 'menuitem',
      onclick: () => {
        close();
        run();
      },
    },
    // The column of the check marks beside it, so that the labels line up.
    h('span', { class: 'menu-check' }),
    h('span', { class: 'menu-label' }, label),
  );

/** What a folded button stands for, in the order the header shows them. */
const foldedMenuItems = (folded: readonly FoldKey[], a: ReposActions, close: () => void): HTMLElement[] =>
  FOLD_KEYS.filter((key) => folded.includes(key)).flatMap((key): HTMLElement[] => {
    switch (key) {
      case 'search':
        return [
          plainMenuItem(
            t('tipRepoSearch'),
            () => (a.searchOpen ? document.getElementById(SEARCH_ID)?.focus() : openSearch()),
            close,
          ),
        ];
      case 'skipped': {
        const { skipped } = a;
        return skipped === undefined
          ? []
          : [plainMenuItem(t('skippedCount', { n: skipped.count }), () => toggleSkipped(skipped), close)];
      }
      case 'hidden':
        return a.hidden === undefined
          ? []
          : [
              menuItem(
                {
                  label: t('hiddenCount', { n: a.hidden.count }),
                  checked: a.hidden.active,
                  changed: false,
                  toggle: toggleHidden,
                },
                close,
              ),
            ];
      case 'view':
        return [
          h('div', { class: 'menu-sep', role: 'separator' }),
          ...repoViewSwitches(a).map((sw) => menuItem(sw, close)),
        ];
    }
  });

/** Stands for the buttons that do not fit: shown by `fitPaneHead` only while some are folded. */
const overflowButton = (): HTMLElement => {
  const button = iconBtn({
    icon: 'more',
    title: t('tipMoreActions'),
    onclick: () => {
      const a = reposPaneView(S, false).actions;
      const head = button.closest<HTMLElement>('.pane-head');
      if (a === undefined || head === null) return;
      const popup = openPopup(
        { anchor: button },
        t('tipMoreActions'),
        foldedMenuItems(foldedKeys(head), a, () => popup.close()),
      );
    },
  });
  button.classList.add('overflow-btn');
  button.setAttribute('aria-haspopup', 'menu');
  button.hidden = true;
  return button;
};

/** The attention and refresh buttons stay while the pane is collapsed: they act on every repo, not on the list. */
const repoActions = (a: ReposActions | undefined): Child[] => [
  attentionButton(),
  ...(a === undefined
    ? []
    : [
        folds('search', searchToggle(a.searchOpen)),
        a.skipped && folds('skipped', skippedCounter(a.skipped)),
        a.hidden && folds('hidden', hiddenCounter(a.hidden)),
        folds('view', viewMenu(repoViewSwitches(a))),
        overflowButton(),
      ]),
  ...refreshSplit(),
];

export const viewReposPane = (size: PaneSize): HTMLElement => {
  const v = reposPaneView(S, size.type === 'collapsed');
  const { query } = v;
  const pane = viewPane({
    id: 'repos',
    size,
    title: t('paneRepos'),
    count: v.countLabel,
    countShort: String(v.count),
    actions: repoActions(v.actions),
    ...(query !== undefined && { lead: () => [repoSearchRow(query)] }),
    body: () => viewRepos(v.body),
    scrollKey: 'repos',
  });
  const head = pane.querySelector<HTMLElement>('.pane-head');
  if (head !== null) watchPaneHead(head);
  return pane;
};

export const trustBtn = (path: string, label: string): HTMLElement => {
  return h(
    'button',
    { class: 'btn trust-btn', title: t('tipTrust', { path }), onclick: () => void trustDir(path) },
    label,
  );
};
