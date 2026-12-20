import assert from 'node:assert/strict';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo, write } from './worker-harness';

const ADD = ['-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'add'] as const;

type Project = {
  readonly dir: string;
  readonly main: string;
  readonly sub: string;
  readonly marker: string;
};

/** A repo whose submodule `m` (`*.t` files go through the filter `x`) differs between `main` and `other`. */
const project = (): Project => {
  const dir = folder();
  const lib = repo(join(dir, 'lib'));
  write(lib, '.gitattributes', '*.t filter=x\n');
  write(lib, 'f.t', 'main\n');
  git(lib, 'add', '.');
  git(lib, 'commit', '-q', '-m', 'files');
  const main = repo(join(dir, 'main'));
  const sub = join(main, 'm');
  git(main, ...ADD, lib, 'm');
  git(main, 'commit', '-q', '-m', 'submodule');
  git(main, 'switch', '-q', '-c', 'other');
  write(sub, 'f.t', 'other\n');
  git(sub, 'commit', '-q', '-a', '-m', 'other');
  git(main, 'commit', '-q', '-a', '-m', 'bump');
  git(main, 'switch', '-q', 'main');
  git(main, 'submodule', '--quiet', 'update');
  git(main, 'config', 'submodule.recurse', 'true');
  return { dir, main, sub, marker: join(dir, 'ran') };
};

/** Makes a repo's own config leave `marker` behind when its filter runs. */
const trap = (sub: string, marker: string): void => {
  git(sub, 'config', 'filter.x.clean', `touch '${marker}'; cat`);
  git(sub, 'config', 'filter.x.smudge', `touch '${marker}'; cat`);
};

const scanned = async (path: string) => {
  const w = await mount(path);
  await w.request('repos.list');
  return w;
};

const branch = (dir: string): string => git(dir, 'branch', '--show-current');

/** A clone with a new submodule commit upstream, which is what makes `git fetch` enter the submodule. */
const behind = (): { clone: string; marker: string } => {
  const { dir, main: upstream, marker } = project();
  const clone = join(dir, 'clone');
  git(dir, '-c', 'protocol.file.allow=always', 'clone', '-q', '--recurse-submodules', upstream, clone);
  git(join(dir, 'lib'), 'commit', '-q', '--allow-empty', '-m', 'next');
  git(join(upstream, 'm'), 'fetch', '-q');
  git(join(upstream, 'm'), 'switch', '-q', '--detach', 'origin/main');
  git(upstream, 'commit', '-q', '-a', '-m', 'next');
  return { clone, marker };
};

const switchToOther = async (main: string) => {
  const w = await scanned(main);
  return w.request('repo.switch', { path: main, branch: 'other', remote: false });
};

test('worker: fetch is refused when a submodule config can run commands', async () => {
  const { clone, marker } = behind();
  git(join(clone, 'm'), 'config', 'core.sshCommand', `touch '${marker}'; false`);
  git(join(clone, 'm'), 'remote', 'set-url', 'origin', 'ssh://example.invalid/lib');
  const w = await scanned(clone);

  const answer = await w.request('repo.fetch', { path: clone });
  assert.match(answer.ok ? '' : answer.error, /modules\/m.*core\.sshcommand/);
  assert.equal(existsSync(marker), false);
});

test('worker: switch is refused when a submodule config can run commands', async () => {
  const p = project();
  trap(p.sub, p.marker);

  const answer = await switchToOther(p.main);
  assert.match(answer.message, /modules\/m.*filter\.x\.clean/);
  assert.equal(answer.ok, false);
  assert.equal(branch(p.main), 'main');
  assert.equal(existsSync(p.marker), false);
});

test('worker: discard is refused when a submodule config can run commands', async () => {
  const p = project();
  write(p.sub, 'f.t', 'changed\n');
  trap(p.sub, p.marker);
  const w = await scanned(p.main);

  const answer = await w.request('file.discard', { path: p.main, files: ['m'], changeGroup: 'unstaged' });
  assert.equal(answer.ok, false);
  assert.equal(existsSync(p.marker), false);
});

test('worker: fetch and switch still follow a submodule with a safe config', async () => {
  const { clone } = behind();
  const w = await scanned(clone);
  assert.deepEqual(await w.request('repo.fetch', { path: clone }), { ok: true });

  const p = project();
  assert.equal((await switchToOther(p.main)).ok, true);
  assert.equal(git(p.sub, 'show', '-s', '--format=%s'), 'other');
});

test('worker: switch without submodule.recurse ignores a submodule config', async () => {
  const p = project();
  git(p.main, 'config', '--unset', 'submodule.recurse');
  trap(p.sub, p.marker);

  assert.equal((await switchToOther(p.main)).ok, true);
  assert.equal(existsSync(p.marker), false);
});

test('worker: a nested submodule config is checked too', async () => {
  const p = project();
  const inner = repo(join(p.dir, 'inner'));
  git(p.sub, ...ADD, inner, 'n');
  git(join(p.sub, 'n'), 'config', 'core.sshCommand', 'false');
  git(p.sub, 'reset', '-q', '--hard');

  const answer = await switchToOther(p.main);
  assert.match(answer.message, /modules\/m\/modules\/n.*core\.sshcommand/);
});

test('worker: a submodule with its own .git directory is checked too', async () => {
  const p = project();
  const own = repo(join(p.main, 'own'));
  git(p.main, 'add', 'own');
  git(p.main, 'commit', '-q', '-m', 'embedded');
  git(own, 'config', 'core.sshCommand', 'false');

  const answer = await switchToOther(p.main);
  assert.match(answer.message, /own\/\.git.*core\.sshcommand/);
});

test('worker: a submodule that moves its working tree outside the repository is refused', async () => {
  const p = project();
  git(p.sub, 'config', 'core.worktree', p.dir);
  rmSync(p.marker, { force: true });

  const answer = await switchToOther(p.main);
  assert.match(answer.message, /modules\/m.*core\.worktree/);
});

test('worker: a submodule that is not checked out is checked too', async () => {
  const p = project();
  git(p.sub, 'config', 'core.sshCommand', 'false');
  git(p.main, 'submodule', '--quiet', 'deinit', '-f', 'm');

  const answer = await switchToOther(p.main);
  assert.match(answer.message, /modules\/m.*core\.sshcommand/);
});

test('worker: a submodule of a linked worktree is followed, and refused when its config can run commands', async () => {
  const p = project();
  const linked = join(p.dir, 'linked');
  // The submodule of a new worktree is cloned from `lib`, which needs the commit that `other` records.
  git(p.sub, 'push', '-q', join(p.dir, 'lib'), 'main:refs/heads/bumped');
  git(p.main, 'worktree', 'add', '-q', '-b', 'linked', linked);
  git(linked, '-c', 'protocol.file.allow=always', 'submodule', '--quiet', 'update', '--init');
  const w = await scanned(linked);
  const request = { path: linked, branch: 'other', remote: false };

  assert.equal((await w.request('repo.switch', request)).ok, true);
  assert.equal(git(join(linked, 'm'), 'show', '-s', '--format=%s'), 'other');

  git(join(linked, 'm'), 'config', 'core.sshCommand', 'false');
  const answer = await w.request('repo.switch', { ...request, branch: 'linked' });
  assert.match(answer.message, /modules\/m.*core\.sshcommand/);
});
