import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo } from './worker-harness';

/** A workspace with the repo `group/main`, and `other/x` that a refresh of `group/main` must leave alone. */
const workspace = (): { ws: string; main: string; other: string } => {
  const ws = folder();
  const main = repo(join(ws, 'group', 'main'));
  const other = repo(join(ws, 'other', 'x'));
  return { ws, main, other };
};
const names = (repos: readonly { name: string }[]): string[] => repos.map((r) => r.name).sort();

test('repo.worktrees: lists a worktree made after the scan, named as a scan names it', async () => {
  const { ws, main } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  const feat = join(ws, 'group', 'feat');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', feat);

  const answer = await w.request('repo.worktrees', { path: main });

  assert.deepEqual(names(answer.added), ['group/feat']);
  assert.deepEqual(answer.removed, []);
  assert.deepEqual(answer.skipped, []);
  assert.equal((await w.request('repo.status', { path: feat })).name, 'group/feat');
});

test('repo.worktrees: lists a worktree that lies outside the folder of the repo', async () => {
  const { ws, main } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', join(ws, 'other', 'wt'));

  assert.deepEqual(names((await w.request('repo.worktrees', { path: main })).added), ['other/wt']);
});

test('repo.worktrees: reports a worktree that was removed', async () => {
  const { ws, main } = workspace();
  const feat = join(ws, 'group', 'feat');
  git(main, 'worktree', 'add', '-q', '-b', 'feat', feat);
  const w = await mount(ws);
  await w.request('repos.list');
  git(main, 'worktree', 'remove', feat);

  const answer = await w.request('repo.worktrees', { path: main });

  assert.deepEqual(answer.removed, [feat]);
  assert.deepEqual(answer.added, []);
});

test('repo.worktrees: a worktree that is already listed is not read again', async () => {
  const { ws, main } = workspace();
  git(main, 'worktree', 'add', '-q', '-b', 'feat', join(ws, 'group', 'feat'));
  const w = await mount(ws);
  await w.request('repos.list');

  const answer = await w.request('repo.worktrees', { path: main });

  assert.deepEqual(answer.added, []);
  assert.deepEqual(answer.removed, []);
});

test('repo.worktrees: leaves the worktrees of other repos alone', async () => {
  const { ws, main, other } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  git(other, 'worktree', 'add', '-q', '-b', 'feat', join(ws, 'other', 'wt'));

  const answer = await w.request('repo.worktrees', { path: main });

  assert.deepEqual(answer.added, []);
  assert.deepEqual(answer.removed, []);
});

test('repo.worktrees: a worktree outside the trusted folders is skipped, not listed', async () => {
  const { ws, main } = workspace();
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'repo-deck-untrusted-')));
  try {
    const w = await mount(ws);
    await w.request('repos.list');
    git(main, 'worktree', 'add', '-q', '-b', 'feat', join(outside, 'wt'));

    const answer = await w.request('repo.worktrees', { path: main });

    assert.deepEqual(answer.added, []);
    assert.deepEqual(
      answer.skipped.map((s) => s.path),
      [join(outside, 'wt')],
    );
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});

test('repo.worktrees: rejects a path that is not a repo of the list', async () => {
  const { ws } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');

  await assert.rejects(w.request('repo.worktrees', { path: join(ws, 'nowhere') }), /./);
  await assert.rejects(w.request('repo.worktrees', { path: 'group/main' }), /invalid repository/);
});
