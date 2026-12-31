import { type RepoStatus } from '../protocol/protocol';

import { folderKey } from '../core/repo/folds';

import { type Child, h, muted } from './dom';
import { entryMenu } from './entry-menu';
import { explorerRow } from './explorer-row';
import { dirTitle, ignoredMark } from './file-icons';
import { type DirLook } from './file-list';
import { loadIgnoredDir } from './loaders';
import { folderDisclosure } from './section';
import { S, t } from './state';

const dimmed = (name: string): Child => dirTitle(name, h('span', { class: 'dim ignored' }, name));

/** What an opened ignored folder holds: read when first shown, one level at a time. */
const ignoredEntries = (repo: RepoStatus, scope: string, dir: string): Node[] => {
  const read = S.ignoredDirs[dir];
  if (read === undefined) {
    queueMicrotask(() => void loadIgnoredDir(repo.path, dir));
    return [muted(t('loading'))];
  }
  if (read.type === 'loading') return [muted(t('loading'))];
  if (read.type === 'failed') return [h('div', { class: 'notice err' }, read.message)];
  const { entries, truncated } = read.value;
  const rows = entries.map((entry) =>
    entry.endsWith('/')
      ? folderDisclosure({
          key: folderKey(scope, entry),
          title: dimmed(entry.slice(dir.length, -1)),
          content: () => h('div', { class: 'tree' }, ...ignoredEntries(repo, scope, entry)),
          openByDefault: false,
        })
      : explorerRow(repo, { path: entry, statusLetter: undefined, ignored: true }, { star: false }),
  );
  return truncated ? [...rows, muted(t('ignoredCapped', { n: entries.length }))] : rows;
};

type IgnoredDir = {
  readonly repo: RepoStatus;
  readonly scope: string;
  readonly name: string;
  readonly path: string;
};

/** The look of an ignored folder of the Explorer tree: dimmed, closed, with no stage or bookmark button. */
export const ignoredDirLook = ({ repo, scope, name, path }: IgnoredDir): DirLook => ({
  open: false,
  title: dimmed(name),
  extra: [ignoredMark()],
  children: () => ignoredEntries(repo, scope, path),
  menu: (folds) => entryMenu(repo, path, { folds, noBookmark: true }),
});
