import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { CallRecord, Outcome } from '../call-log/call-log';

import { checkTrace as check } from './write-refresh-model';

const c = (name: string, path?: string, outcome?: Outcome): CallRecord => ({
  name,
  ...(path === undefined ? {} : { path }),
  ...(outcome === undefined ? {} : { outcome }),
});
// Names only: no path and no outcome
const checkTrace = (names: readonly string[]) => check(names.map((name) => c(name)));

test('write refresh: a write followed by the read the panel makes after it is allowed', () => {
  assert.deepEqual(checkTrace(['file.stage', 'repo.status']), [{ type: 'allowed', write: 'file.stage', at: 0 }]);
});

test('write refresh: a read before the write does not count', () => {
  assert.deepEqual(checkTrace(['repo.status', 'file.stage']), [
    { type: 'forbidden', write: 'file.stage', at: 1, expected: 'repo.status' },
  ]);
});

test('write refresh: a write the panel always reads after is forbidden without that read', () => {
  assert.deepEqual(checkTrace(['repo.commit', 'repo.files']), [
    { type: 'forbidden', write: 'repo.commit', at: 0, expected: 'repo.status' },
  ]);
});

test('write refresh: a write the panel reads after only on success is undetermined without that read', () => {
  assert.deepEqual(checkTrace(['file.trash']), [
    { type: 'undetermined', write: 'file.trash', at: 0, expected: 'repos.list' },
  ]);
  assert.deepEqual(checkTrace(['file.trash', 'repos.list']), [{ type: 'allowed', write: 'file.trash', at: 0 }]);
});

test('write refresh: every write of a run is checked', () => {
  assert.deepEqual(checkTrace(['file.discard', 'file.discard', 'repo.status']), [
    { type: 'allowed', write: 'file.discard', at: 0 },
    { type: 'allowed', write: 'file.discard', at: 1 },
  ]);
  assert.deepEqual(
    checkTrace(['file.stage', 'repo.status', 'file.stage']).map((v) => v.type),
    ['allowed', 'forbidden'],
  );
});

test('write refresh: requests that are not writes get no verdict', () => {
  assert.deepEqual(checkTrace(['repos.list', 'repo.files', 'trust.revocations']), []);
});

// What src/panel/ does after each write, written out from the requirements, not from RULES
const ALWAYS_READS_STATUS = ['file.stage', 'file.discard', 'repo.commit', 'repo.undoCommit'];
const READS_LIST_ON_SUCCESS = [
  'repo.switch',
  'file.create',
  'file.trash',
  'worktree.remove',
  'trust.add',
  'trust.revoke',
];
const ALWAYS_READS_LIST = ['repo.fetch'];

test('write refresh: each write has the read the panel makes after it', () => {
  for (const write of ALWAYS_READS_STATUS) assert.equal(checkTrace([write, 'repo.status'])[0]?.type, 'allowed', write);
  for (const write of [...READS_LIST_ON_SUCCESS, ...ALWAYS_READS_LIST]) {
    assert.equal(checkTrace([write, 'repos.list'])[0]?.type, 'allowed', write);
  }
});

test('write refresh: without that read, only the writes the panel reads after on any outcome are forbidden', () => {
  for (const write of [...ALWAYS_READS_STATUS, ...ALWAYS_READS_LIST]) {
    assert.equal(checkTrace([write])[0]?.type, 'forbidden', write);
  }
  for (const write of READS_LIST_ON_SUCCESS) assert.equal(checkTrace([write])[0]?.type, 'undetermined', write);
});

test('write refresh: a refused write needs no read, a successful one does', () => {
  for (const write of READS_LIST_ON_SUCCESS) {
    assert.equal(check([c(write, '/r', 'refused')])[0]?.type, 'allowed', `${write} refused`);
    assert.equal(check([c(write, '/r', 'ok')])[0]?.type, 'forbidden', `${write} ok`);
    assert.equal(check([c(write, '/r', 'ok'), c('repos.list')])[0]?.type, 'allowed', `${write} ok then read`);
  }
});

test('write refresh: a write that is read after on any outcome is forbidden without that read, refused or not', () => {
  for (const write of [...ALWAYS_READS_STATUS, ...ALWAYS_READS_LIST]) {
    for (const outcome of ['ok', 'refused', 'threw'] as const) {
      assert.equal(check([c(write, '/r', outcome)])[0]?.type, 'forbidden', `${write} ${outcome}`);
    }
  }
});

test('write refresh: a removed worktree is read after when the request threw, not when it was refused', () => {
  assert.equal(check([c('worktree.remove', '/r/wt', 'threw')])[0]?.type, 'forbidden');
  assert.equal(check([c('worktree.remove', '/r/wt', 'refused')])[0]?.type, 'allowed');
  assert.equal(check([c('repo.switch', '/r', 'threw')])[0]?.type, 'allowed');
});

test('write refresh: a write with no outcome and a read missing is undetermined only if the panel reads after some outcomes', () => {
  assert.equal(check([c('file.trash', '/r')])[0]?.type, 'undetermined');
  assert.equal(check([c('file.stage', '/r')])[0]?.type, 'forbidden');
});

test('write refresh: a read of another repo does not satisfy the write', () => {
  assert.deepEqual(check([c('file.stage', '/r/a'), c('repo.status', '/r/b')]), [
    { type: 'forbidden', write: 'file.stage', at: 0, expected: 'repo.status' },
  ]);
});

test('write refresh: a read of the same repo satisfies the write', () => {
  assert.deepEqual(check([c('file.stage', '/r/a'), c('repo.status', '/r/b'), c('repo.status', '/r/a')]), [
    { type: 'allowed', write: 'file.stage', at: 0 },
  ]);
  assert.equal(check([c('file.stage', '/r/a/'), c('repo.status', '/r/a')])[0]?.type, 'allowed');
});

test('write refresh: a read without a path covers every repo', () => {
  assert.equal(check([c('repo.switch', '/r/a', 'ok'), c('repos.list')])[0]?.type, 'allowed');
});

test('write refresh: one read after several writes of the same repo satisfies all of them', () => {
  assert.deepEqual(
    check([c('file.discard', '/r/a'), c('file.discard', '/r/a'), c('repo.status', '/r/a')]).map((v) => v.type),
    ['allowed', 'allowed'],
  );
});

// header.ts fetchAll: the fetches go out three at a time, and `refresh()` follows the whole pool on any outcome
test('write refresh: parallel fetches are all read after once the pool is done, whatever order they were sent in', () => {
  const fetches = ['/r/a', '/r/b', '/r/c', '/r/d'].map((path) => c('repo.fetch', path, 'ok'));
  assert.deepEqual(
    check([...fetches, c('repos.list')]).map((v) => v.type),
    ['allowed', 'allowed', 'allowed', 'allowed'],
  );
  // A list read before the last fetch does not cover it
  assert.deepEqual(
    check([...fetches.slice(0, 3), c('repos.list'), fetches[3] as CallRecord]).map((v) => v.type),
    ['allowed', 'allowed', 'allowed', 'forbidden'],
  );
});

test('write refresh: a failed fetch is still read after', () => {
  for (const outcome of ['refused', 'threw'] as const) {
    assert.equal(check([c('repo.fetch', '/r/a', outcome)])[0]?.type, 'forbidden', outcome);
  }
});

// trust.add is sent from two places: the restore form reads after a success only, the trust button after any outcome.
// The model keeps the rule both satisfy.
test('write refresh: a refused trust change needs no read, a successful one does', () => {
  for (const write of ['trust.add', 'trust.revoke']) {
    assert.equal(check([c(write, '/r', 'refused')])[0]?.type, 'allowed', `${write} refused`);
    assert.equal(check([c(write, '/r', 'threw')])[0]?.type, 'allowed', `${write} threw`);
    assert.equal(check([c(write, '/r', 'ok')])[0]?.type, 'forbidden', `${write} ok`);
    assert.equal(check([c(write, '/r', 'ok'), c('repos.list')])[0]?.type, 'allowed', `${write} ok then read`);
  }
});
