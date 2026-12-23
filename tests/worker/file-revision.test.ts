import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo, write } from './worker-harness';

const commit = (dir: string, message: string): string => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
};

/** a.txt changes in `second`; `third` only touches b.txt. */
const history = (): { ws: string; first: string; second: string; third: string } => {
  const ws = repo(join(folder(), 'ws'));
  const first = git(ws, 'rev-parse', 'HEAD');
  write(ws, 'a.txt', 'a\nsecond\n');
  const second = commit(ws, 'second');
  write(ws, 'b.txt', 'b\n');
  const third = commit(ws, 'third');
  return { ws, first, second, third };
};

test('file.revision: starts at the last commit that changed the file, not at HEAD', async () => {
  const { ws, second } = history();
  const w = await mount(ws);
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'a.txt' }), {
    ok: true,
    hash: second,
    file: 'a.txt',
  });
});

test('file.revision: steps to the next older commit of the file and stops at the oldest', async () => {
  const { ws, first, second } = history();
  const w = await mount(ws);
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'a.txt', before: second }), {
    ok: true,
    hash: first,
    file: 'a.txt',
  });
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'a.txt', before: first }), {
    ok: false,
    reason: 'no-history',
  });
});

test('file.revision: follows a rename and names the file as that commit had it', async () => {
  const { ws, first, second } = history();
  git(ws, 'mv', 'a.txt', 'renamed.txt');
  const renamed = commit(ws, 'rename');
  const w = await mount(ws);
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'renamed.txt' }), {
    ok: true,
    hash: renamed,
    file: 'renamed.txt',
    origFile: 'a.txt',
  });
  // The caller passes the path the file had before the commit it stands on.
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'a.txt', before: renamed }), {
    ok: true,
    hash: second,
    file: 'a.txt',
  });
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'a.txt', before: second }), {
    ok: true,
    hash: first,
    file: 'a.txt',
  });
});

test('file.revision: says there is no history for a file that was never committed', async () => {
  const { ws } = history();
  write(ws, 'new.txt', 'x\n');
  const w = await mount(ws);
  assert.deepStrictEqual(await w.request('file.revision', { path: ws, file: 'new.txt' }), {
    ok: false,
    reason: 'no-history',
  });
});

test('file.revision: says there is no history in a repository without commits', async () => {
  const dir = join(folder(), 'ws');
  git(folder(), 'init', '-q', '-b', 'main', dir);
  write(dir, 'a.txt', 'a\n');
  const w = await mount(dir);
  assert.deepStrictEqual(await w.request('file.revision', { path: dir, file: 'a.txt' }), {
    ok: false,
    reason: 'no-history',
  });
});

test('file.revision: rejects a path outside the repository and a hash that git would read as an option', async () => {
  const { ws, second } = history();
  const w = await mount(ws);
  await assert.rejects(w.request('file.revision', { path: ws, file: '../x' }), /invalid path/);
  await assert.rejects(w.request('file.revision', { path: ws, file: 'a.txt', before: '--all' }), /invalid commit hash/);
  assert.ok(second);
});
