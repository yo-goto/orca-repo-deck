import { childDirs, type TreeNode } from './filetree';

/** A folder disclosure: the key its state is kept under, and how it starts. */
export type Fold = {
  readonly key: string;
  readonly openByDefault: boolean;
};

export const folderKey = (scope: string, path: string): string => `t:${scope}:${path}`;

export type FoldTree = {
  readonly scope: string;
  readonly openByDefault: boolean;
  /** The folder itself, ending with `/`. */
  readonly path: string;
};

/** The folder of `node` and every folder below it. */
export const folderFolds = <T>(node: TreeNode<T>, tree: FoldTree): readonly Fold[] => [
  { key: folderKey(tree.scope, tree.path), openByDefault: tree.openByDefault },
  ...childDirs(node).flatMap((child) => folderFolds(child, { ...tree, path: `${tree.path}${child.name}/` })),
];

/** The folders above `file` in a tree whose folders start closed. */
export const ancestorFolds = (scope: string, file: string): readonly Fold[] => {
  const names = file.split('/').slice(0, -1);
  return names.map((_, i) => ({ key: folderKey(scope, `${names.slice(0, i + 1).join('/')}/`), openByDefault: false }));
};

/** What the other folders of a set of siblings hold. A key the folder shares with one of them stays its own. */
export const otherFolds = (own: readonly Fold[], siblings: readonly (readonly Fold[])[]): readonly Fold[] => {
  const kept = new Set(own.map((f) => f.key));
  return siblings.flat().filter((f) => !kept.has(f.key));
};

/** The closed set (keys toggled away from their default) after opening or closing `folds`. */
export const setFolds = (closed: ReadonlySet<string>, folds: readonly Fold[], open: boolean): ReadonlySet<string> => {
  const keys = new Set(folds.map((f) => f.key));
  const toggled = folds.filter((f) => f.openByDefault !== open).map((f) => f.key);
  return new Set([...[...closed].filter((key) => !keys.has(key)), ...toggled]);
};
