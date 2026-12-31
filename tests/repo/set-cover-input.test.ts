// Turns a mutator kill-matrix report, the cost report and the ledger into the input of the set cover.
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { coverInput, type KillMatrixReport } from '../../tools/testing/set-cover-input.ts';

const A = 'tests/core/a.test.ts#invariant: a-one: first';
const B = 'tests/core/a.test.ts#second';
const C = 'tests/core/b.test.ts#third';

const mutant = (id: string, status: string, killedBy: readonly string[] = []) => ({ id, status, killedBy });

const report = (
  mutants: readonly ReturnType<typeof mutant>[],
  incomplete: readonly string[] = [],
): KillMatrixReport => ({
  files: { 'src/core/x.ts': { mutants } },
  killMatrix: {
    observations: [A, B, C].map((test) => ({ test, incomplete: incomplete.includes(test) ? 1 : 0 })),
  },
});

const costFiles = [
  { file: '/work/tests/core/a.test.ts', tests: 2, durationMs: 100 },
  { file: '/work/tests/core/b.test.ts', tests: 1, durationMs: 30 },
];

const build = (given: KillMatrixReport, ledger = [{ id: 'a-one', file: 'core/a.test.ts' }]) =>
  coverInput({ report: given, costFiles, ledger });

test('set cover input: the cost of a file is shared equally by its tests', () => {
  const { input } = build(report([mutant('m1', 'Killed', [A, B, C])]));
  assert.deepEqual(
    [...input.costs],
    [
      [A, 50],
      [B, 50],
      [C, 30],
    ],
  );
});

test('set cover input: only killed mutants have killers; timeouts, survivors and uncovered mutants are targets nobody covers', () => {
  const { input } = build(
    report([
      mutant('m1', 'Killed', [A]),
      mutant('m2', 'Timeout', [A]),
      mutant('m3', 'Survived'),
      mutant('m4', 'NoCoverage'),
      mutant('m5', 'CompileError'),
    ]),
  );
  assert.deepEqual(
    [...input.targets.keys()],
    ['src/core/x.ts#m1', 'src/core/x.ts#m2', 'src/core/x.ts#m3', 'src/core/x.ts#m4'],
  );
  assert.deepEqual(input.targets.get('src/core/x.ts#m1'), [A]);
  for (const id of ['m2', 'm3', 'm4']) assert.deepEqual(input.targets.get(`src/core/x.ts#${id}`), []);
});

test('set cover input: an incomplete test is not evidence, so a mutant only it kills is left uncovered', () => {
  const { input } = build(report([mutant('m1', 'Killed', [A, B]), mutant('m2', 'Killed', [B])], [B]));
  assert.deepEqual(input.targets.get('src/core/x.ts#m1'), [A]);
  assert.deepEqual(input.targets.get('src/core/x.ts#m2'), []);
});

test('set cover input: the tests the ledger names are protected', () => {
  const { input } = build(report([mutant('m1', 'Killed', [B])]));
  assert.deepEqual([...input.protectedTests], [A]);
});
