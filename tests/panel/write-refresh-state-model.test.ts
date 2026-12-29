import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { CallRecord, Outcome } from '../call-log/call-log';

import { checkTrace } from './write-refresh-model';
import { finish, initial, isFresh, step, verdictsOf } from './write-refresh-state-model';

const c = (name: string, path?: string, outcome?: Outcome): CallRecord => ({
  name,
  ...(path === undefined ? {} : { path }),
  ...(outcome === undefined ? {} : { outcome }),
});
const run = (calls: readonly CallRecord[]) => calls.reduce(step, initial);

test('write refresh state model: a repo with no write is fresh', () => {
  assert.equal(isFresh(initial), true);
  assert.equal(isFresh(run([c('repos.list'), c('repo.status', '/r/a')])), true);
});

test('write refresh state model: a successful write leaves the repo pending until the read of the same repo', () => {
  const written = run([c('file.stage', '/r/a', 'ok')]);
  assert.equal(isFresh(written), false);
  assert.equal(isFresh(step(written, c('repo.status', '/r/b'))), false);
  assert.equal(isFresh(step(written, c('repo.files', '/r/a'))), false);
  assert.equal(isFresh(step(written, c('repo.status', '/r/a'))), true);
});

test('write refresh state model: a write the panel does not read after on that outcome leaves the repo fresh', () => {
  assert.equal(isFresh(run([c('repo.switch', '/r/a', 'refused')])), true);
  assert.equal(isFresh(run([c('worktree.remove', '/r/a', 'refused')])), true);
  assert.equal(isFresh(run([c('worktree.remove', '/r/a', 'threw')])), false);
});

test('write refresh state model: a read without a path returns every repo to fresh', () => {
  assert.equal(isFresh(run([c('repo.switch', '/r/a', 'ok'), c('file.trash', '/r/b', 'ok'), c('repos.list')])), true);
});

test('write refresh state model: another write while pending keeps it pending until each read is made', () => {
  const state = run([c('file.stage', '/r/a', 'ok'), c('repo.switch', '/r/a', 'ok'), c('repo.status', '/r/a')]);
  assert.equal(isFresh(state), false);
  assert.equal(isFresh(step(state, c('repos.list'))), true);
});

test('write refresh state model: a trace that ends pending is rejected', () => {
  assert.deepEqual(finish(run([c('file.stage', '/r/a', 'ok')])), [
    { type: 'forbidden', write: 'file.stage', at: 0, expected: 'repo.status' },
  ]);
});

test('write refresh state model: a trace that ends fresh is allowed', () => {
  assert.deepEqual(finish(run([c('file.stage', '/r/a', 'ok'), c('repo.status', '/r/a')])), [
    { type: 'allowed', write: 'file.stage', at: 0 },
  ]);
});

test('write refresh state model: an unfinished write is undetermined only if the panel reads after some outcomes', () => {
  assert.equal(finish(run([c('file.trash', '/r/a')]))[0]?.type, 'undetermined');
  assert.equal(finish(run([c('file.stage', '/r/a')]))[0]?.type, 'forbidden');
});

const NAMES = [
  'file.stage',
  'file.discard',
  'repo.commit',
  'repo.undoCommit',
  'repo.switch',
  'file.create',
  'file.trash',
  'worktree.remove',
  'repo.status',
  'repos.list',
  'repo.files',
  'repo.fetch',
];
const call = fc.record(
  {
    name: fc.constantFrom(...NAMES),
    path: fc.constantFrom('/r/a', '/r/a/', '/r/b'),
    outcome: fc.constantFrom<Outcome>('ok', 'refused', 'threw'),
  },
  { requiredKeys: ['name'] },
);

test('write refresh state model: agrees with checkTrace on any trace', () => {
  fc.assert(
    fc.property(fc.array(call, { maxLength: 12 }), (calls) => {
      assert.deepEqual(verdictsOf(calls), checkTrace(calls));
    }),
    { numRuns: 500 },
  );
});
