// Picks the cheapest set of tests that still kills every target, and names the tests left over as review candidates.
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { setCover, substitutesFor, type CoverInput } from '../../tools/testing/set-cover.ts';

// The example from the idea note: R1..R6 are targets, the numbers are the cost in ms.
const COSTS = new Map([
  ['T1', 12],
  ['T2', 18],
  ['T3', 25],
  ['T4', 16],
  ['T5', 8],
  ['T6', 65],
  ['T7', 10],
]);

const TARGETS = new Map([
  ['R1', ['T1', 'T2', 'T6']],
  ['R2', ['T1', 'T2', 'T3', 'T6']],
  ['R3', ['T3', 'T6', 'T7']],
  ['R4', ['T3', 'T4', 'T6']],
  ['R5', ['T4', 'T6']],
  ['R6', ['T5']],
]);

const input = (patch: Partial<CoverInput> = {}): CoverInput => ({
  targets: TARGETS,
  costs: COSTS,
  protectedTests: new Set(),
  ...patch,
});

const solved = (given: CoverInput) => {
  const result = setCover(given);
  assert.ok(result.ok, 'the cover should be found');
  return result;
};

test('set cover: picks the cheapest cover of a known matrix', () => {
  const result = solved(input());
  assert.deepEqual([...result.kept].sort(), ['T1', 'T4', 'T5', 'T7']);
  assert.deepEqual([...result.candidates].sort(), ['T2', 'T3', 'T6']);
  assert.equal(result.keptCost, 46);
  assert.deepEqual(result.uncovered, []);
});

test('set cover: protected tests are always kept', () => {
  const result = solved(input({ protectedTests: new Set(['T6']) }));
  assert.ok(result.protectedKept.includes('T6'));
  assert.ok(!result.candidates.includes('T6'));
  // T6 already kills R1..R5, so only R6 is left and T5 is the only test that kills it.
  assert.deepEqual([...result.kept].sort(), ['T5', 'T6']);
  assert.equal(result.keptCost, 73);
});

test('set cover: uncoverable targets are reported, not dropped', () => {
  const targets = new Map([...TARGETS, ['R7', [] as readonly string[]]]);
  const result = solved(input({ targets }));
  assert.deepEqual(result.uncovered, ['R7']);
  // The other targets still get their cover.
  assert.deepEqual([...result.kept].sort(), ['T1', 'T4', 'T5', 'T7']);
});

test('set cover: a test without a cost is reported instead of guessed', () => {
  const costs = new Map(COSTS);
  costs.delete('T7');
  const result = setCover(input({ costs }));
  assert.ok(!result.ok);
  assert.deepEqual(result.error, { type: 'missing-cost', tests: ['T7'] });
});

test('set cover: a protected test keeps its place when it is not needed to kill anything', () => {
  const costs = new Map([...COSTS, ['T8', 100]]);
  const result = solved(input({ costs, protectedTests: new Set(['T8']) }));
  assert.ok(result.kept.includes('T8'));
  assert.ok(!result.candidates.includes('T8'));
});

test('set cover: a candidate lists the kept tests that kill the same targets, most shared first', () => {
  const { kept } = solved(input());
  const t6 = substitutesFor({ targets: TARGETS, kept, candidate: 'T6', limit: 2 });
  assert.equal(t6.kills, 5);
  assert.deepEqual(t6.substitutes, [
    { test: 'T1', shared: 2 },
    { test: 'T4', shared: 2 },
  ]);
  const t2 = substitutesFor({ targets: TARGETS, kept, candidate: 'T2', limit: 3 });
  assert.equal(t2.kills, 2);
  assert.deepEqual(t2.substitutes, [{ test: 'T1', shared: 2 }]);
});

test('set cover: a candidate whose targets no kept test shares has no substitute', () => {
  const targets = new Map([...TARGETS, ['R8', ['T9']]]);
  const found = substitutesFor({ targets, kept: ['T1'], candidate: 'T9', limit: 3 });
  assert.equal(found.kills, 1);
  assert.deepEqual(found.substitutes, []);
});
