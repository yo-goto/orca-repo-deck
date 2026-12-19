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

/** The bookmark of a whole repo: a folder bookmark of its root, which no relative path collides with. */
export const REPO_BOOKMARK = '/';

export const isRepoBookmarked = (list: readonly string[] | undefined): boolean =>
  list?.includes(REPO_BOOKMARK) ?? false;

/** A bookmarked folder ends with `/` and covers everything under it. */
export const covers = (bookmark: string, path: string): boolean => {
  if (bookmark === REPO_BOOKMARK) return true;
  return bookmark.endsWith('/') ? path.startsWith(bookmark) : path === bookmark;
};

/** A repo bookmark stands in for the others of the repo, which stay saved, so that no file is listed twice. */
export const listedBookmarks = (list: readonly string[]): readonly string[] =>
  isRepoBookmarked(list) ? [REPO_BOOKMARK] : list;

/** What a content search under the bookmarks is limited to: nothing when the whole repo is bookmarked. */
export const searchedPaths = (list: readonly string[] | undefined): readonly string[] | undefined =>
  isRepoBookmarked(list) ? undefined : list;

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

/** The repos the all bookmarks view lists, in the order of `repos`: not hidden, with a bookmark. */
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
    const whole = path === REPO_BOOKMARK;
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
