import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo } from './worker-harness';

/** A workspace with the repo `group/main`, and `other/x` that a rescan of `group` must leave alone. */
const workspace = (): { ws: string; main: string; other: string } => {
  const ws = folder();
  const main = repo(join(ws, 'group', 'main'));
  const other = repo(join(ws, 'other', 'x'));
  return { ws, main, other };
};
const names = (repos: readonly { name: string }[]): string[] => repos.map((r) => r.name).sort();

test('repos.rescan: lists a worktree made after the scan, and leaves the repos outside the folder out', async () => {
  const { ws, main } = workspace();
  const w = await mount(ws);
  assert.deepEqual(names((await w.request('repos.list')).repos), ['group/main', 'other/x']);

  mkdirSync(join(ws, 'group', 'sub'));
  git(main, 'worktree', 'add', '-q', '-b', 'feat', join(ws, 'group', 'sub', 'feat'));
  const answer = await w.request('repos.rescan', { folder: join(ws, 'group') });

  assert.deepEqual(names(answer.repos), ['group/main', 'group/sub/feat']);
  assert.deepEqual(answer.skipped, []);
});

test('repos.rescan: the worktree it found can be read as a repo afterwards, with the name of the scan', async () => {
  const { ws, main } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  mkdirSync(join(ws, 'group', 'sub'));
  const feat = join(ws, 'group', 'sub', 'feat');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', feat);
  await w.request('repos.rescan', { folder: join(ws, 'group') });

  const status = await w.request('repo.status', { path: feat });
  assert.equal(status.name, 'group/sub/feat');
});

test('repos.rescan: a worktree that was removed is no longer listed', async () => {
  const { ws, main } = workspace();
  const feat = join(ws, 'group', 'feat');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', feat);
  const w = await mount(ws);
  assert.ok(names((await w.request('repos.list')).repos).includes('group/feat'));

  git(main, 'worktree', 'remove', feat);
  assert.deepEqual(names((await w.request('repos.rescan', { folder: join(ws, 'group') })).repos), ['group/main']);
});

test('repos.rescan: a worktree of a repo in the folder that lies outside it is listed', async () => {
  const { ws, main } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', join(ws, 'other', 'wt'));

  const answer = await w.request('repos.rescan', { folder: join(ws, 'group') });
  assert.deepEqual(names(answer.repos), ['group/main', 'other/wt']);
});

test('repos.rescan: looks as deep as a full scan does, counted from the root of the workspace', async () => {
  const ws = folder();
  repo(join(ws, 'a', 'b', 'c'));
  repo(join(ws, 'a', 'b', 'c', 'd'));
  const w = await mount(ws);
  const full = names((await w.request('repos.list')).repos);

  assert.deepEqual(names((await w.request('repos.rescan', { folder: join(ws, 'a') })).repos), full);
});

test('repos.rescan: rejects a folder outside the workspace and a relative one', async () => {
  const { ws, other } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');

  await assert.rejects(w.request('repos.rescan', { folder: join(ws, '..') }), /invalid folder/);
  await assert.rejects(w.request('repos.rescan', { folder: 'group' }), /invalid folder/);
  await assert.rejects(w.request('repos.rescan', { folder: join(other, '..', '..', '..') }), /invalid folder/);
});
