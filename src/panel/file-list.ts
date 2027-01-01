import { type FileEntry } from '../protocol/protocol';

import { rowDir } from '../core/panel/present';
import { type Remote } from '../core/remote';
import { allFiles, buildTree, childDirs, type TreeNode } from '../core/repo/filetree';
import { folderFolds, folderKey, type Fold } from '../core/repo/folds';

import { type Child, h, muted } from './dom';
import { stCls, rowIcon, dirTitle, viewStatusLetter } from './file-icons';
import { foldActions } from './folds';
import { type ViewSwitch } from './list-tools';
import { assertNever } from './never';
import { setPref } from './persist';
import { type RowActions } from './row-menu';
import { folderDisclosure } from './section';
import { t, S, type FileTree } from './state';

export type DirLook = {
  open: boolean;
  title: Child;
  count?: number;
  extra?: Child[];
  head?: Node | undefined;
  /** Fills the folder when opened, in place of the folders and files of the tree (an ignored folder is read then). */
  children?: () => Node[];
  /** Builds the context menu handler; `folds` are the fold items of the folder. */
  menu?: (folds: () => RowActions) => (e: MouseEvent) => void;
};

const plainDir = <T>(n: TreeNode<T>, name: string): DirLook => ({
  open: true,
  title: name,
  count: allFiles(n).length,
});

export type TreeRender<T> = {
  readonly scope: string;
  readonly row: (f: T, tree: boolean) => Node[];
  readonly look?: (n: TreeNode<T>, name: string, path: string) => DirLook;
};

/** What each of a set of sibling folders contains, the folder itself included. */
export type PeerFolds = () => readonly (readonly Fold[])[];

type TreeAt = {
  readonly prefix?: string;
  /** Given where the sibling folders are not all folders of `node`. */
  readonly peers?: PeerFolds;
};

/** Collapsible folders, one level each, then the files. */
export const treeNodes = <T extends { path: string }>(
  node: TreeNode<T>,
  render: TreeRender<T>,
  { prefix = '', peers }: TreeAt = {},
): Node[] => {
  const { scope, row, look = plainDir } = render;
  const out: Node[] = [];
  const dirs = childDirs(node);
  for (const cur of dirs) {
    const { name } = cur;
    const path = `${prefix}${name}/`;
    const { open, title, count, extra, head, menu, children } = look(cur, name, path);
    const d = folderDisclosure({
      key: folderKey(scope, path),
      title,
      content: () =>
        h('div', { class: 'tree' }, head, ...(children ? children() : treeNodes(cur, render, { prefix: path }))),
      openByDefault: open,
      count,
      extra,
    });
    if (menu) {
      const foldsOf = (dir: TreeNode<T>): readonly Fold[] =>
        folderFolds(dir, { scope, openByDefault: open, path: `${prefix}${dir.name}/` });
      const siblings: PeerFolds = peers ?? (() => dirs.map(foldsOf));
      d.addEventListener(
        'contextmenu',
        menu(() => foldActions(foldsOf(cur), siblings())),
      );
    }
    out.push(d);
  }
  out.push(...node.files.flatMap((f) => row(f, true)));
  return out;
};

type RowState = {
  readonly key: string;
  readonly selected: boolean;
  readonly onclick: () => void;
  readonly actions?: Child[] | undefined;
  readonly menu?: ((e: MouseEvent) => void) | undefined;
  /** What the row puts on a drag; without it the row cannot be dragged. */
  readonly dragText?: string | undefined;
};

/** A file row: icon colored by state, name, folder (flat list only), state letter on the right. */
const fileRow = (
  f: FileEntry,
  tree: boolean,
  { key, selected, onclick, actions = [], menu, dragText }: RowState,
): HTMLElement => {
  const i = f.path.lastIndexOf('/');
  const desc = rowDir(f.path, tree, f.origPath);
  return h(
    'div',
    {
      class: 'row' + (selected ? ' cur' : ''),
      'data-key': key,
      onclick,
      ...(menu && { oncontextmenu: menu }),
      ...(dragText !== undefined && {
        draggable: 'true',
        ondragstart: (e: DragEvent) => {
          if (!e.dataTransfer) return;
          e.dataTransfer.setData('text/plain', dragText);
          e.dataTransfer.effectAllowed = 'copy';
        },
      }),
    },
    h(
      'div',
      { class: 'title frow' },
      rowIcon(f.path, stCls(f.statusLetter)),
      h('span', { class: S.fileIcons ? `fname ${stCls(f.statusLetter)}` : 'fname' }, f.path.slice(i + 1)),
      ...actions,
      viewStatusLetter(f.statusLetter),
    ),
    desc && h('div', { class: 'desc' }, desc),
  );
};

export type FileListView<T> = {
  readonly scope: string;
  readonly isSelected: (f: T) => boolean;
  readonly onSelect: (f: T) => void;
  readonly actions?: (f: T) => Child[];
  readonly below?: (f: T) => Node | undefined;
  readonly menu?: (f: T) => (e: MouseEvent) => void;
  /** What a file row puts on a drag; `undefined` keeps the row from being dragged. */
  readonly dragText?: (f: T) => string | undefined;
  readonly dirMenu?: (files: readonly T[], path: string, folds: () => RowActions) => (e: MouseEvent) => void;
  readonly dirActions?: (files: readonly T[], path: string) => Child[];
  readonly dirBelow?: (files: readonly T[], path: string) => Node | undefined;
};

/** File list, flat or as a tree, according to `S.fileView`. */
export const fileList = <T extends FileEntry>(files: readonly T[], view: FileListView<T>): HTMLElement => {
  const { scope, isSelected, onSelect, actions, below, menu, dragText, dirActions, dirBelow, dirMenu } = view;
  const row = (f: T, tree: boolean): Node[] => {
    const r = fileRow(f, tree, {
      key: `file:${JSON.stringify([scope, f.path])}`,
      selected: isSelected(f),
      onclick: () => onSelect(f),
      actions: actions?.(f),
      menu: menu?.(f),
      dragText: dragText?.(f),
    });
    const b = below?.(f);
    return b ? [r, b] : [r];
  };
  const look = (n: TreeNode<T>, name: string, path: string): DirLook => {
    const all = allFiles(n);
    const extra = dirActions?.(all, path);
    const head = dirBelow?.(all, path);
    return {
      open: true,
      title: dirTitle(name, name),
      count: all.length,
      ...(extra ? { extra } : {}),
      ...(head ? { head } : {}),
      ...(dirMenu ? { menu: (folds) => dirMenu(all, path, folds) } : {}),
    };
  };
  return h(
    'div',
    { class: 'list' },
    ...(S.fileView === 'tree'
      ? treeNodes(buildTree(files), { scope, row, look })
      : files.flatMap((f) => row(f, false))),
  );
};

const setFileView = (v: 'flat' | 'tree'): void => {
  setPref('fileView', v);
};

/** Flat or tree is how the list is drawn, not a narrowing of it: it never marks the View button. */
export const treeSwitch = (): ViewSwitch => {
  const tree = S.fileView === 'tree';
  return { label: t('tipTree'), checked: tree, changed: false, toggle: () => setFileView(tree ? 'flat' : 'tree') };
};

export const remoteView = <T, R extends Node | Node[]>(r: Remote<T>, ready: (value: T) => R): R | HTMLElement => {
  switch (r.type) {
    case 'loading':
      return muted(t('loading'));
    case 'failed':
      return h('div', { class: 'notice err' }, r.message);
    case 'ready':
      return ready(r.value);
    default:
      return assertNever(r);
  }
};

export const treeCapped = (tree: FileTree): Child =>
  tree.total > tree.paths.length && muted(t('treeCapped', { n: tree.paths.length, total: tree.total }));
