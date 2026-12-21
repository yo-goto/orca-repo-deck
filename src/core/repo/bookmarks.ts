import { isRecord } from '../unknown';

import { stronger, type ExplorerFile } from './explorer';

export type Bookmarks = Readonly<Record<string, readonly string[]>>;

export type BookmarkView = {
  readonly path: string;
  readonly dir: boolean;
  readonly missing: boolean;
  readonly statusLetter: string | undefined;
  readonly files: readonly ExplorerFile[];
};

/** The folder bookmark of the repo's own folder: no relative path collides with it. */
export const REPO_FOLDER_BOOKMARK = '/';

export const isRepoFolderBookmarked = (list: readonly string[] | undefined): boolean =>
  list?.includes(REPO_FOLDER_BOOKMARK) ?? false;

/** A bookmarked folder ends with `/` and covers everything under it. */
export const covers = (bookmark: string, path: string): boolean => {
  if (bookmark === REPO_FOLDER_BOOKMARK) return true;
  return bookmark.endsWith('/') ? path.startsWith(bookmark) : path === bookmark;
};

/** It stands in for the others of the repo, which stay saved, so that no file is listed twice. */
export const listedBookmarks = (list: readonly string[]): readonly string[] =>
  isRepoFolderBookmarked(list) ? [REPO_FOLDER_BOOKMARK] : list;

type Change = { readonly path: string };

/** The changed files the bookmarks of a repo cover: a file both staged and unstaged counts once. */
export const bookmarkedChangeCount = (list: readonly string[], changes: readonly Change[]): number =>
  new Set(changes.filter((c) => list.some((b) => covers(b, c.path))).map((c) => c.path)).size;

/** What a content search under the bookmarks is limited to: nothing when the whole repo is bookmarked. */
export const searchedPaths = (list: readonly string[] | undefined): readonly string[] | undefined =>
  isRepoFolderBookmarked(list) ? undefined : list;

export const toggleBookmark = (list: readonly string[], path: string): readonly string[] => {
  return list.includes(path) ? list.filter((p) => p !== path) : [...list, path].sort((a, b) => a.localeCompare(b));
};

export const parseBookmarks = (v: unknown): Bookmarks => {
  if (!isRecord(v) || Array.isArray(v)) return {};
  return Object.fromEntries(
    Object.entries(v).flatMap(([repo, list]: readonly [string, unknown]) => {
      const paths = Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : [];
      return paths.length ? [[repo, paths] as const] : [];
    }),
  );
};

/** The repos the Bookmarks pane lists, in the order of `repos`: not hidden, with a bookmark. */
export const bookmarkedRepos = <T extends { readonly path: string }>(
  repos: readonly T[],
  hidden: ReadonlySet<string>,
  bookmarks: Bookmarks,
): readonly T[] => repos.filter((r) => !hidden.has(r.path) && (bookmarks[r.path]?.length ?? 0) > 0);

type BookmarkTree = { readonly files: readonly ExplorerFile[]; readonly dirs?: readonly string[] };

export const bookmarkViews = (
  list: readonly string[],
  { files, dirs = [] }: BookmarkTree,
  onlyChanged: boolean,
): readonly BookmarkView[] => {
  return listedBookmarks(list).flatMap((path) => {
    const dir = path.endsWith('/');
    const all = files.filter((f) => covers(path, f.path));
    const statusLetter = all.reduce<string | undefined>(
      (c, f) => (f.statusLetter !== undefined ? stronger(c, f.statusLetter) : c),
      undefined,
    );
    const shown = onlyChanged ? all.filter((f) => f.statusLetter !== undefined) : all;
    const whole = path === REPO_FOLDER_BOOKMARK;
    if (onlyChanged && !shown.length && (whole || (!dir && all.length))) return [];
    const missing = !whole && all.length === 0 && !(dir && dirs.some((d) => d.startsWith(path)));
    return [{ path, dir, missing, statusLetter, files: shown }];
  });
};

export const toggleRepoBookmark = (all: Bookmarks, repo: string, path: string): Bookmarks => {
  const { [repo]: current = [], ...rest } = all;
  const list = toggleBookmark(current, path);
  return list.length ? { ...rest, [repo]: list } : rest;
};
