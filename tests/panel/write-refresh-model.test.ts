import assert from 'node:assert/strict';
import { test } from 'vitest';

import { checkTrace } from './write-refresh-model';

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
  assert.deepEqual(checkTrace(['repos.list', 'repo.files', 'repo.fetch', 'trust.add']), []);
});

// What src/panel/ does after each write, written out from the requirements, not from RULES
const ALWAYS_READS_STATUS = ['file.stage', 'file.discard', 'repo.commit', 'repo.undoCommit'];
const READS_LIST_ON_SUCCESS = ['repo.switch', 'file.create', 'file.trash', 'worktree.remove'];

test('write refresh: each write has the read the panel makes after it', () => {
  for (const write of ALWAYS_READS_STATUS) assert.equal(checkTrace([write, 'repo.status'])[0]?.type, 'allowed', write);
  for (const write of READS_LIST_ON_SUCCESS) {
    assert.equal(checkTrace([write, 'repos.list'])[0]?.type, 'allowed', write);
  }
});

test('write refresh: without that read, only the writes the panel reads after on any outcome are forbidden', () => {
  for (const write of ALWAYS_READS_STATUS) {
    assert.equal(checkTrace([write])[0]?.type, 'forbidden', write);
  }
  for (const write of READS_LIST_ON_SUCCESS) assert.equal(checkTrace([write])[0]?.type, 'undetermined', write);
});
