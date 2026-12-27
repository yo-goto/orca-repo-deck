import { isInside } from '../git/safety';

/**
 * Puts what a rescan of `folder` found in place of what the list had inside it. An entry outside the folder is
 * replaced only when the rescan found the same path again, as a worktree of a repo in the folder can lie outside it.
 */
export const replaceInFolder = <T extends { readonly path: string }>(
  list: readonly T[],
  folder: string,
  found: readonly T[],
): readonly T[] => {
  const foundPaths = new Set(found.map((f) => f.path));
  return [...list.filter((e) => !isInside(e.path, folder) && !foundPaths.has(e.path)), ...found];
};
