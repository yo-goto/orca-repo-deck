import { type RepoStatus } from '../protocol/protocol';

import { type PaneSize } from '../core/panel/panes';
import {
  bookmarkedChangeCount,
  bookmarkedRepos,
  isRepoFolderBookmarked,
  listedBookmarks,
  REPO_FOLDER_BOOKMARK,
} from '../core/repo/bookmarks';

import { enterHint, hitRows, type HitRows } from './content-search';
import { h, iconBtn, muted, rowBtn } from './dom';
import { bookmarkBtn } from './explorer-row';
import { remoteView, treeCapped } from './file-list';
import { searchTools } from './list-tools';
import { openFromBookmarksPane, searchBookmarksPane } from './loaders';
import { viewPane } from './pane';
import { setPref } from './persist';
import { folderDisclosure } from './section';
import { t, S, dispatch, dispatchQuietly, activeRepos, repoChanges, type FileTree } from './state';
import { bookmarkRows } from './tabs/bookmarks';

const tools = (): HTMLElement => {
  const on = S.bookmarksPaneSearchMode === 'content';
  return searchTools(
    {
      id: 'q-bookmarks-pane',
      query: S.bookmarksPaneQuery,
      onQuery: (text, composing) => {
        const change = { type: 'bookmarksPaneQuery', text } as const;
        if (composing) dispatchQuietly(change);
        else dispatch(change);
      },
      sort: S.sort.bookmarks,
      onSort: (key) => {
        setPref('sort', { ...S.sort, bookmarks: key });
      },
      contents: {
        on,
        toggle: () => dispatch({ type: 'bookmarksPaneSearchMode', mode: on ? 'path' : 'content' }),
        search: () => void searchBookmarksPane(),
      },
    },
    iconBtn({
      icon: 'filter',
      title: t('onlyDirty'),
      onclick: () => {
        setPref('bookmarksChanged', !S.bookmarksChanged);
      },
      active: S.bookmarksChanged,
    }),
  );
};

const openChanges = (repo: RepoStatus): void => {
  setPref('tab', 'changes');
  dispatch({ type: 'query', tab: 'changes', text: '' });
  openFromBookmarksPane(repo.path);
};

const searching = (): boolean => Object.keys(S.repoGreps).length > 0;

/** The path search of the box: none while it searches the contents. */
const pathQuery = (): string => (S.bookmarksPaneSearchMode === 'content' ? '' : S.bookmarksPaneQuery);

type RepoRows = { readonly repo: RepoStatus; readonly tree: FileTree; readonly hits: HitRows | undefined };

const rowsOf = ({ repo, tree, hits }: RepoRows): HTMLElement => {
  const list = S.bookmarks[repo.path] ?? [];
  const query = pathQuery();
  const scope = `${repo.path}:bm${query.trim() || hits ? '?' : ''}`;
  return bookmarkRows({ repo, list, tree, hits, query, sort: S.sort.bookmarks, scope });
};

/** The content of one heading, or `undefined` when the filters leave nothing of the repo. */
const repoBody = (repo: RepoStatus): HTMLElement | undefined => {
  const read = S.repoContents[repo.path]?.contents ?? { type: 'loading' };
  if (read.type !== 'ready') return remoteView(read, () => h('div'));
  const { tree } = read.value;
  const filtered = (hits: HitRows | undefined): HTMLElement | undefined => {
    const rows = rowsOf({ repo, tree, hits });
    return rows.childNodes.length === 0 ? undefined : h('div', { class: 'stack' }, rows, treeCapped(tree));
  };
  if (!searching()) return filtered(undefined);
  const grep = S.repoGreps[repo.path];
  if (!grep) return undefined;
  if (grep.result.type !== 'ready') return remoteView(grep.result, () => h('div'));
  const { value } = grep.result;
  const body = filtered(hitRows(repo, grep.query, value));
  if (body && value.truncated) body.append(muted(t('grepCapped')));
  return body;
};

const repoBookmarks = (repo: RepoStatus): HTMLElement[] => {
  const body = repoBody(repo);
  if (!body) return [];
  // A filtered list keeps its own folds: a closed heading must not hide what was searched for.
  const filtered = searching() || pathQuery().trim() !== '';
  return [
    folderDisclosure({
      key: `bmpane:${repo.path}${filtered ? '?' : ''}`,
      title: repo.name,
      content: h('div', { class: 'tree' }, body),
      count: listedBookmarks(S.bookmarks[repo.path] ?? []).length,
      extra: [
        isRepoFolderBookmarked(S.bookmarks[repo.path]) && bookmarkBtn(repo, REPO_FOLDER_BOOKMARK, 'sum-btn'),
        rowBtn({ icon: 'diff', title: t('tipRepoChanges'), onclick: () => openChanges(repo) }, 'sum-btn'),
      ],
    }),
  ];
};

const emptyText = (): HTMLElement => {
  const query = S.bookmarksPaneQuery.trim();
  if (searching()) return muted(t('grepNoMatch', { q: Object.values(S.repoGreps)[0]?.query ?? query }));
  return muted(pathQuery().trim() ? t('noMatch', { q: query }) : t('noChangedBookmarks'));
};

export const viewBookmarksPane = (size: PaneSize): HTMLElement => {
  const repos = bookmarkedRepos(activeRepos(), S.hidden, S.bookmarks);
  const count = repos.reduce((n, r) => n + listedBookmarks(S.bookmarks[r.path] ?? []).length, 0);
  const changed = repos.reduce((n, r) => n + bookmarkedChangeCount(S.bookmarks[r.path] ?? [], repoChanges(r.path)), 0);
  const body = (): HTMLElement => {
    if (repos.length === 0) return muted(t('noBookmarks'));
    const rows = repos.flatMap(repoBookmarks);
    return rows.length ? h('div', { class: 'list' }, ...rows) : emptyText();
  };
  return viewPane({
    id: 'bookmarks',
    size,
    title: t('tabBookmarks'),
    count,
    aside: changed > 0 && h('span', { class: 'pane-changed' }, t('bookmarksChangedCount', { n: changed })),
    lead: () =>
      [
        repos.length > 0 && tools(),
        S.bookmarksPaneSearchMode === 'content' &&
          enterHint(S.bookmarksPaneQuery, Object.values(S.repoGreps)[0]?.query),
      ].filter((el) => el !== false),
    body,
    scrollKey: 'bookmarks',
  });
};
