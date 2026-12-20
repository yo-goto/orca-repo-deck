// The repository check reads only the config of the repository itself, and git runs the one of a submodule
// when fetch, switch or restore enter it.
import { readdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { isInside, parseConfigZ, recursesSubmodules, riskySubmoduleKeys } from '../core/git/safety';
import type { RepoDir } from '../core/git/types';
import { t } from '../core/i18n/i18n';
import { errorField } from '../core/unknown';

import { git, readConfig } from './git';
import { fsIO } from './operations';
import { gitDirs } from './scan';

type Submodule = {
  readonly gitDir: string;
  /** Missing for a submodule that has a git directory but is not checked out. */
  readonly worktree?: string | undefined;
};

type Finding = { readonly config: string; readonly keys: readonly string[] };

const absent = (e: unknown): undefined => {
  const code = errorField(e, 'code');
  if (code !== 'ENOENT' && code !== 'ENOTDIR') throw e;
};

/** `path` with the symlinks of its existing part followed. */
const realOf = async (path: string): Promise<string> =>
  (await fsIO(() => realpath(path)).catch(absent)) ?? join(await realOf(dirname(path)), relative(dirname(path), path));

/** The git directories under `modules`: a submodule name may hold slashes, so they lie at any depth. */
const moduleDirs = async (dir: string, seen = new Set<string>()): Promise<readonly string[]> => {
  const found: string[] = [];
  for (const name of (await fsIO(() => readdir(dir)).catch(absent)) ?? []) {
    const path = await realOf(join(dir, name));
    if (seen.has(path) || (await fsIO(() => stat(path)).catch(absent))?.isDirectory() !== true) continue;
    seen.add(path);
    if (await fsIO(() => stat(join(path, 'HEAD'))).catch(absent)) found.push(path);
    else found.push(...(await moduleDirs(path, seen)));
  }
  return found;
};

/** The checked out submodules that the index of `module` lists. */
const checkedOut = async (repo: RepoDir, { gitDir, worktree }: Submodule): Promise<readonly Submodule[]> => {
  if (worktree === undefined) return [];
  const index = await git(repo, [`--git-dir=${gitDir}`, `--work-tree=${worktree}`, 'ls-files', '-s', '-z']);
  const found: Submodule[] = [];
  for (const line of index.split('\0')) {
    if (!line.startsWith('160000 ')) continue;
    const path = join(worktree, line.slice(line.indexOf('\t') + 1));
    const [own] = (await gitDirs(path).catch(absent)) ?? [];
    if (own !== undefined) found.push({ gitDir: own, worktree: path });
  }
  return found;
};

const riskyKeys = async (repo: RepoDir, gitDir: string): Promise<readonly string[]> => {
  // `--work-tree` overrides `core.worktree`, which may name a folder that is gone.
  const out = await git(repo, [
    `--git-dir=${gitDir}`,
    `--work-tree=${gitDir}`,
    'config',
    '--list',
    '--show-scope',
    '-z',
  ]);
  const root = await realOf(repo);
  const targets = new Map<string, string>();
  for (const { key, value } of parseConfigZ(out))
    if (key === 'core.worktree' && value !== undefined) targets.set(value, await realOf(resolve(gitDir, value)));
  return riskySubmoduleKeys(parseConfigZ(out), (value) => {
    const target = targets.get(value);
    return (
      target !== undefined &&
      target !== root &&
      isInside(target, root) &&
      !relative(root, target).split(sep).includes('.git')
    );
  });
};

/** The first submodule, at any depth, whose config can run commands. */
const riskySubmodule = async (repo: RepoDir): Promise<Finding | undefined> => {
  const [top] = (await gitDirs(repo)) ?? [];
  if (top === undefined) throw new Error('unreadable git directory');
  const seen = new Set<string>();
  const visit = async (module: Submodule): Promise<Finding | undefined> => {
    // The checked out ones first: only with their folder can their own submodules be listed.
    for (const next of await checkedOut(repo, module)) {
      const finding = await check(next);
      if (finding) return finding;
    }
    for (const gitDir of await moduleDirs(join(module.gitDir, 'modules'))) {
      const finding = await check({ gitDir });
      if (finding) return finding;
    }
    return undefined;
  };
  const check = async (module: Submodule): Promise<Finding | undefined> => {
    if (seen.has(module.gitDir)) return undefined;
    seen.add(module.gitDir);
    // Vetted before `ls-files` runs in it.
    const keys = await riskyKeys(repo, module.gitDir);
    if (keys.length === 0) return visit(module);
    return { config: relative(await realOf(repo), join(module.gitDir, 'config')), keys };
  };
  return visit({ gitDir: top, worktree: repo });
};

/** Why an action that enters submodules must not run, `undefined` if it may. */
export const submoduleRefusal = async (repo: RepoDir): Promise<string | undefined> => {
  const finding = await riskySubmodule(repo);
  return finding && t('submoduleRisky', { config: finding.config, keys: finding.keys.join(', ') });
};

/** `submoduleRefusal` for switch and restore, which enter submodules only with `submodule.recurse`. */
export const recursionRefusal = async (repo: RepoDir): Promise<string | undefined> =>
  recursesSubmodules(parseConfigZ(await readConfig(repo))) ? submoduleRefusal(repo) : undefined;
