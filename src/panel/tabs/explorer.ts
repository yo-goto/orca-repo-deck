import { type RepoStatus } from '../../protocol/protocol';

import { filterDirs, filterFiles, sortFiles } from '../../core/panel/listquery';
import { showsIgnored } from '../../core/panel/model';
import { REPO_FOLDER_BOOKMARK } from '../../core/repo/bookmarks';
import {
  explorerFiles,
  folderStatusLetters,
  ignoredFiles,
  ignoredFolders,
  type ExplorerFile,
} from '../../core/repo/explorer';
import { allFiles, buildTree, type TreeNode } from '../../core/repo/filetree';

import { isBookmarked, toggleBookmark } from '../actions';
import { contentHint, contentView, pathQuery, searchingContents, type HitRows } from '../content-search';
import { h } from '../dom';
import { addEntryBtn, entryMenu } from '../entry-menu';
import { bookmarkBtn, explorerRow } from '../explorer-row';
import { letteredDirTitle } from '../file-icons';
import { type DirLook, remoteView, treeNodes, treeCapped } from '../file-list';
import { ignoredDirLook } from '../ignored-dir';
import { listTools, noMatch, searchScope, viewMenu } from '../list-tools';
import { setShowIgnored } from '../loaders';
import { pathStageBtns } from '../stage';
import { changedFiles, S, t, type FileTree } from '../state';

export const viewExplorer = (repo: RepoStatus): HTMLElement => {
  return remoteView(S.tree, (tree) => explorerList(repo, tree));
};

/** The files holding the words, in a tree with their folders opened, each with the lines found. */
const foundTree =
  (repo: RepoStatus) =>
  ({ paths, below }: HitRows): HTMLElement => {
    const files = sortFiles(explorerFiles(paths, changedFiles()), S.sort.explorer);
    const statusLetters = folderStatusLetters(files);
    const look = (n: TreeNode<ExplorerFile>, name: string, path: string): DirLook => ({
      open: true,
      title: letteredDirTitle(name, statusLetters.get(path.slice(0, -1))),
      count: allFiles(n).length,
      menu: (folds) => entryMenu(repo, path, { folds }),
    });
    const row = (f: ExplorerFile): Node[] => {
      const lines = below(f);
      return lines ? [explorerRow(repo, f), lines] : [explorerRow(repo, f)];
    };
    return h('div', { class: 'list' }, ...treeNodes(buildTree(files), { scope: `${repo.path}:explorer?`, row, look }));
  };

const viewOptions = (repo: RepoStatus): HTMLElement => {
  const on = showsIgnored(S);
  const bookmarked = isBookmarked(repo, REPO_FOLDER_BOOKMARK);
  return viewMenu(
    [{ label: t('viewIgnored'), checked: on, changed: on !== S.ignoredByDefault, toggle: () => setShowIgnored(!on) }],
    [
      {
        label: t('bookmarkRepoFolder'),
        checked: bookmarked,
        changed: false,
        toggle: () => toggleBookmark(repo, REPO_FOLDER_BOOKMARK),
      },
    ],
  );
};

const listRest = (repo: RepoStatus): HTMLElement =>
  h('div', { class: 'list-rest', oncontextmenu: entryMenu(repo, '') });

const explorerList = (repo: RepoStatus, tree: FileTree): HTMLElement => {
  if (searchingContents('explorer'))
    return h(
      'div',
      { class: 'stack stack-fill' },
      listTools('explorer', viewOptions(repo)),
      contentView('explorer', repo, foundTree(repo)),
      listRest(repo),
    );
  const files = explorerFiles(tree.paths, changedFiles());
  const statusLetters = folderStatusLetters(files);
  const query = pathQuery('explorer');
  const scope = searchScope('explorer', `${repo.path}:explorer`);
  const ignoredDirs = new Set(ignoredFolders(tree.ignored));
  const shown = sortFiles(filterFiles([...files, ...ignoredFiles(tree.ignored)], query), S.sort.explorer);
  const dirs = filterDirs([...tree.dirs, ...ignoredDirs], query);
  const look = (_: TreeNode<ExplorerFile>, name: string, path: string): DirLook => {
    if (ignoredDirs.has(path)) return ignoredDirLook({ repo, scope, name, path });
    return {
      open: !!query.trim(),
      title: letteredDirTitle(name, statusLetters.get(path.slice(0, -1))),
      extra: [
        addEntryBtn(repo, path),
        ...pathStageBtns(repo, path, { cls: 'sum-btn', query }),
        bookmarkBtn(repo, path, 'sum-btn'),
      ],
      menu: (folds) => entryMenu(repo, path, { stageQuery: query, bookmark: true, folds }),
    };
  };
  return h(
    'div',
    { class: 'stack stack-fill' },
    listTools('explorer', viewOptions(repo)),
    contentHint('explorer'),
    shown.length || dirs.length || !query.trim()
      ? h(
          'div',
          { class: 'list', oncontextmenu: entryMenu(repo, '') },
          ...treeNodes(buildTree(shown, dirs), {
            scope,
            row: (f) => [explorerRow(repo, f)],
            look,
          }),
        )
      : noMatch('explorer'),
    treeCapped(tree),
    listRest(repo),
  );
};
