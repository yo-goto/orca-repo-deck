import type { FileEntry, PrFile } from '../protocol/protocol';

import { parseNameStatus } from '../core/git/parse';
import type { GitArg, Hash, RelPath, RepoDir } from '../core/git/types';

import { assertHash, assertRel } from './args';
import { cappedDiff, git } from './git';

const DIFF_ARGS = [
  '--literal-pathspecs',
  'diff',
  '--no-ext-diff',
  '--no-textconv',
  '--ignore-submodules=all',
  '--find-renames',
] as const;
export const localBase = async (repo: RepoDir, base: string): Promise<Hash> =>
  assertHash((await git(repo, ['merge-base', assertHash(base), 'HEAD'])).trim());
const untrackedFiles = async (repo: RepoDir): Promise<readonly string[]> =>
  (await git(repo, ['ls-files', '--others', '--exclude-standard', '-z'])).split('\0').filter(Boolean);

type LocalPatch = {
  readonly base: Hash;
  readonly file: RelPath;
  readonly origPath: string | undefined;
  readonly untracked: boolean;
};
const patchArgs = ({ base, file, origPath, untracked }: LocalPatch): readonly GitArg[] => [
  ...DIFF_ARGS,
  '-U1000000',
  '--inter-hunk-context=0',
  '--src-prefix=a/',
  '--dst-prefix=b/',
  ...(untracked ? ['--no-index' as const] : [base]),
  '--',
  ...(untracked ? ['/dev/null' as const] : origPath === undefined ? [] : [assertRel(origPath)]),
  file,
];
export const localPatch = async (repo: RepoDir, input: LocalPatch): Promise<{ diff: string; truncated: boolean }> =>
  cappedDiff(repo, patchArgs(input));
type LocalFileStatus = FileEntry & { readonly untracked: boolean };

const localFileStatuses = async (repo: RepoDir, base: Hash): Promise<readonly LocalFileStatus[]> => {
  const [names, untracked] = await Promise.all([
    git(repo, ['-c', 'core.quotepath=false', ...DIFF_ARGS, '--name-status', base]),
    untrackedFiles(repo),
  ]);
  return [
    ...parseNameStatus(names).map((entry) => ({ ...entry, untracked: false })),
    ...untracked.map((path) => ({ path, statusLetter: 'A', untracked: true })),
  ];
};

export const localFiles = async (repo: RepoDir, base: Hash): Promise<readonly PrFile[]> => {
  const entries = await localFileStatuses(repo, base);
  return Promise.all(
    entries.map(async ({ untracked, ...entry }) => {
      const file = assertRel(entry.path);
      const args = patchArgs({ base, file, origPath: entry.origPath, untracked });
      const { diff } = await cappedDiff(repo, [
        ...args.slice(0, DIFF_ARGS.length),
        '--numstat',
        ...args.slice(DIFF_ARGS.length),
      ]);
      const [added, deleted] = diff.split('\t');
      const additions = Number(added);
      const deletions = Number(deleted);
      return {
        ...entry,
        additions: Number.isFinite(additions) ? additions : 0,
        deletions: Number.isFinite(deletions) ? deletions : 0,
        viewed: 'unviewed' as const,
      };
    }),
  );
};
export const localFile = async (repo: RepoDir, base: Hash, path: RelPath): Promise<LocalFileStatus> => {
  const files = await localFileStatuses(repo, base);
  const entry = files.find((file) => file.path === path);
  if (entry === undefined) throw new Error('This file is no longer changed. Reload the local files.');
  return entry;
};
