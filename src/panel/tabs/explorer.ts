import { type RepoStatus } from '../../protocol/protocol';

import { filterDirs, filterFiles, sortFiles } from '../../core/panel/listquery';
import { REPO_FOLDER_BOOKMARK } from '../../core/repo/bookmarks';
import { explorerFiles, folderStatusLetters, type ExplorerFile } from '../../core/repo/explorer';
import { allFiles, buildTree, type TreeNode } from '../../core/repo/filetree';

import { isBookmarked, toggleBookmark } from '../actions';
import { contentHint, contentView, pathQuery, searchingContents, type HitRows } from '../content-search';
import { h, iconBtn } from '../dom';
import { addEntryBtn, entryMenu } from '../entry-menu';
import { bookmarkBtn, explorerRow } from '../explorer-row';
import { letteredDirTitle } from '../file-icons';
import { type DirLook, remoteView, treeNodes, treeCapped } from '../file-list';
import { listTools, noMatch, searchScope } from '../list-tools';
import { pathStageBtns } from '../stage';
import { changedFiles, t, S, type FileTree } from '../state';

/** The repo's own folder has no row to carry a star: its button heads the list. */
const repoFolderBtn = (repo: RepoStatus): HTMLElement => {
  const label = t('bookmarkRepoFolder');
  const b = iconBtn({ icon: 'star', title: label, onclick: () => toggleBookmark(repo, REPO_FOLDER_BOOKMARK) });
  b.classList.add('repo-folder-bm');
  b.setAttribute('aria-pressed', String(isBookmarked(repo, REPO_FOLDER_BOOKMARK)));
  b.append(label);
  return b;
};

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
      menu: entryMenu(repo, path),
    });
    const row = (f: ExplorerFile): Node[] => {
      const lines = below(f);
      return lines ? [explorerRow(repo, f), lines] : [explorerRow(repo, f)];
    };
    return h('div', { class: 'list' }, ...treeNodes(buildTree(files), { scope: `${repo.path}:explorer?`, row, look }));
  };

const explorerList = (repo: RepoStatus, tree: FileTree): HTMLElement => {
  if (searchingContents('explorer'))
    return h(
      'div',
      { class: 'stack' },
      listTools('explorer'),
      repoFolderBtn(repo),
      contentView('explorer', repo, foundTree(repo)),
    );
  const files = explorerFiles(tree.paths, changedFiles());
  const statusLetters = folderStatusLetters(files);
  const query = pathQuery('explorer');
  const shown = sortFiles(filterFiles(files, query), S.sort.explorer);
  const dirs = filterDirs(tree.dirs, query);
  const look = (_: TreeNode<ExplorerFile>, name: string, path: string): DirLook => {
    return {
      open: !!query.trim(),
      title: letteredDirTitle(name, statusLetters.get(path.slice(0, -1))),
      extra: [
        addEntryBtn(repo, path),
        ...pathStageBtns(repo, path, { cls: 'sum-btn', query }),
        bookmarkBtn(repo, path, 'sum-btn'),
      ],
      menu: entryMenu(repo, path, { stageQuery: query, bookmark: true }),
    };
  };
  return h(
    'div',
    { class: 'stack' },
    listTools('explorer'),
    contentHint('explorer'),
    repoFolderBtn(repo),
    shown.length || dirs.length || !query.trim()
      ? h(
          'div',
          { class: 'list', oncontextmenu: entryMenu(repo, '') },
          ...treeNodes(buildTree(shown, dirs), {
            scope: searchScope('explorer', `${repo.path}:explorer`),
            row: (f) => [explorerRow(repo, f)],
            look,
          }),
        )
      : noMatch('explorer'),
    treeCapped(tree),
  );
};
