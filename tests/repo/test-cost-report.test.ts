import assert from 'node:assert/strict';
import { test } from 'vitest';

import { summarize, type VitestResult } from '../../tools/dev/test-cost-report.ts';
import { isBusy } from '../../tools/testing/machine-load.ts';

const file = (name: string, startTime: number, endTime: number, tests: number) => ({
  name,
  startTime,
  endTime,
  assertionResults: Array.from({ length: tests }, () => ({})),
});
const before: VitestResult = {
  testResults: [file('fast.ts', 10, 15, 1), file('slow.ts', 100, 130, 2)],
};
const after: VitestResult = { testResults: [file('slow.ts', 100, 150, 3)] };

test('test cost: files are listed slowest first', () => {
  const { files } = summarize(before, { selection: 'all' });
  assert.deepEqual(
    files.map((entry) => [entry.file, entry.durationMs, entry.tests]),
    [
      ['slow.ts', 30, 2],
      ['fast.ts', 5, 1],
    ],
  );
});

test('test cost: no delta without a comparable baseline', () => {
  const first = summarize(before, { selection: 'all' });
  assert.equal(first.files[0]?.deltaMs, undefined);
  assert.equal(summarize(after, { selection: 'selected' }, first).files[0]?.deltaMs, undefined);
});

test('test cost: the delta is measured against a baseline with the same conditions', () => {
  const first = summarize(before, { selection: 'all' });
  assert.equal(summarize(after, { selection: 'all' }, first).files[0]?.deltaMs, 20);
});

test('test cost: the load before the run is kept in the report, and absent when it was not read', () => {
  assert.equal(summarize(before, { selection: 'all' }, undefined, 2.5).loadBefore, 2.5);
  assert.equal('loadBefore' in summarize(before, { selection: 'all' }), false);
});

test('machine load: a load above half of the CPUs is busy, half of them or less is not', () => {
  assert.equal(isBusy(4, 8), false);
  assert.equal(isBusy(4.01, 8), true);
  assert.equal(isBusy(0, 8), false);
});
