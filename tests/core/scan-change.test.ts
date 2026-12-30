import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { ReadableRepo, RepoStatus, UnreadableRepo } from '../../src/protocol/protocol';

import { scanReport } from '../../src/core/repo/scan-change';

const repo = (name: string, over: Partial<ReadableRepo> = {}): ReadableRepo => ({
  name,
  path: `/w/${name}`,
  branch: 'main',
  detached: false,
  ahead: 0,
  behind: 0,
  staged: 0,
  unstaged: 0,
  untracked: 0,
  conflicts: 0,
  stash: 0,
  lastCommitSubject: 'init',
  linkedWorktree: false,
  ...over,
});
const broken = (name: string, error = 'fatal'): UnreadableRepo => ({ name, path: `/w/${name}`, error });

test('scanReport: the same repos with the same status say nothing', () => {
  const list: RepoStatus[] = [repo('a'), repo('b'), broken('c')];
  assert.equal(
    scanReport(
      list,
      list.map((r) => ({ ...r })),
      0,
    ),
    undefined,
  );
});

test('scanReport: a repo made, a repo gone and a status that moved are counted apart', () => {
  const before = [repo('a'), repo('b'), repo('c')];
  const after = [repo('a', { staged: 1 }), repo('c'), repo('d')];
  assert.deepEqual(scanReport(before, after, 0), {
    change: { added: 1, removed: 1, changed: 1 },
    unreadable: 0,
  });
});

test('scanReport: each field of the status that the rows show counts as a change', () => {
  const moved: Partial<ReadableRepo>[] = [
    { branch: 'dev' },
    { detached: true },
    { upstream: 'origin/main' },
    { ahead: 1 },
    { behind: 1 },
    { staged: 1 },
    { unstaged: 1 },
    { untracked: 1 },
    { conflicts: 1 },
    { stash: 1 },
  ];
  for (const over of moved)
    assert.equal(scanReport([repo('a')], [repo('a', over)], 0)?.change.changed, 1, JSON.stringify(over));
});

test('scanReport: the time and subject of the last commit alone are not a change', () => {
  assert.equal(scanReport([repo('a')], [repo('a', { lastCommitSubject: 'next', lastCommitAt: 5 })], 0), undefined);
});

test('scanReport: a repo that became unreadable is a change, and counts as unreadable', () => {
  assert.deepEqual(scanReport([repo('a')], [broken('a')], 0), {
    change: { added: 0, removed: 0, changed: 1 },
    unreadable: 1,
  });
});

test('scanReport: statuses that could not be asked are reported even when nothing changed, and an old unreadable repo is not', () => {
  const list = [repo('a'), broken('b')];
  assert.deepEqual(scanReport(list, list, 2), { change: { added: 0, removed: 0, changed: 0 }, unreadable: 2 });
  assert.equal(scanReport(list, list, 0), undefined);
});

test('scanReport: a repo that was unreadable and can be read again is a change, not an unreadable one', () => {
  assert.deepEqual(scanReport([broken('a')], [repo('a')], 0), {
    change: { added: 0, removed: 0, changed: 1 },
    unreadable: 0,
  });
});
