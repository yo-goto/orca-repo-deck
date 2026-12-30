import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'vitest';

import { folder, git, mount, repo, write } from './worker-harness';

const byName = <T extends { name: string }>(repos: readonly T[]): T[] =>
  [...repos].sort((a, b) => a.name.localeCompare(b.name));

const workspace = (): { ws: string; a: string; b: string } => {
  const ws = folder();
  return { ws, a: repo(join(ws, 'a')), b: repo(join(ws, 'b')) };
};

test('repos.list: with defer, the first answer lists every repo to read and holds no status of a repo not read yet', async () => {
  const { ws, a, b } = workspace();
  const w = await mount(ws);
  const c = repo(join(ws, 'c'));

  const answer = await w.request('repos.list', { defer: true });

  assert.deepEqual([...answer.pending].sort(), [a, b, c]);
  assert.deepEqual(
    byName(answer.repos).map((r) => r.name),
    ['a', 'b'],
  );
});

test('repos.list: the statuses read one by one give what one full scan gives', async () => {
  const { ws, a } = workspace();
  const w = await mount(ws);
  write(a, 'dirty.txt', 'x\n');

  const first = await w.request('repos.list', { defer: true });
  const { statuses: read } = await w.request('repo.statuses', { paths: first.pending });
  const full = await w.request('repos.list');

  const untracked = (repos: readonly { name: string; error?: unknown; untracked?: number }[]): number =>
    repos.find((r) => r.name === 'a')?.untracked ?? -1;
  assert.equal(untracked(first.repos), 0);
  assert.equal(untracked(read), 1);
  assert.deepEqual(full.pending, []);
  assert.equal(read.length, 2);
  assert.deepEqual(byName(read), byName(full.repos));
});

test('repos.list: a repo read before keeps its last status in the first answer, and a repo made since is read first', async () => {
  const { ws, a } = workspace();
  const w = await mount(ws);
  await w.request('repos.list');
  write(a, 'dirty.txt', 'x\n');
  const c = repo(join(ws, 'c'));

  const answer = await w.request('repos.list', { defer: true });

  assert.deepEqual(answer.pending[0], c);
  assert.deepEqual(
    byName(answer.repos).map((r) => r.name),
    ['a', 'b'],
  );
  const kept = answer.repos.find((r) => r.name === 'a');
  assert.equal(kept !== undefined && kept.error === undefined ? kept.untracked : -1, 0);
});

test('repos.list: a worktree removed since the last scan is gone from the first answer', async () => {
  const { ws, a } = workspace();
  const feat = join(ws, 'feat');
  git(a, 'worktree', 'add', '-q', '-b', 'feat', feat);
  const w = await mount(ws);
  await w.request('repos.list');

  git(a, 'worktree', 'remove', feat);
  const answer = await w.request('repos.list', { defer: true });

  assert.deepEqual(answer.pending.includes(feat), false);
  assert.deepEqual(
    answer.repos.some((r) => r.path === feat),
    false,
  );
});

test('repo.statuses: a repo first read after a deferred list is named as the scan names it', async () => {
  const ws = folder();
  const deep = repo(join(ws, 'group', 'deep'));
  const w = await mount(ws);
  await w.request('repos.list', { defer: true });

  const { statuses } = await w.request('repo.statuses', { paths: [deep] });

  assert.equal(statuses[0]?.name, 'group/deep');
});

test('repo.statuses: it leaves the status bar alone, and statusBar.refresh sums up what was read', async () => {
  const { ws } = workspace();
  const w = await mount(ws);
  const first = await w.request('repos.list', { defer: true });
  const updates = (): number => w.host.callsOf('statusBar.update').length;
  // The worker updates the status bar when it starts: wait until that has landed.
  for (let quiet = 0, seen = -1; quiet < 4; seen = updates()) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    quiet = updates() === seen && seen > 0 ? quiet + 1 : 0;
  }
  const before = updates();

  await w.request('repo.statuses', { paths: first.pending });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(updates(), before);

  await w.request('statusBar.refresh');
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(updates(), before + 1);
});

test('repo.statuses: a path the scan did not list is left out, and the others are read', async () => {
  const { ws, a } = workspace();
  const w = await mount(ws);
  await w.request('repos.list', { defer: true });

  const { statuses } = await w.request('repo.statuses', { paths: [a, join(ws, 'nowhere')] });

  assert.deepEqual(
    statuses.map((r) => r.path),
    [a],
  );
});
