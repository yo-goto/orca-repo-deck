import assert from 'node:assert/strict';
import { test } from 'vitest';

import { budgetWarnings, parseBudget, type Budget } from '../../tools/dev/test-budget.ts';

const budget: Budget = {
  thresholds: { tests: 10, durationMs: 20 },
  exceptions: [],
};

test('budget: no baseline gives no warning', () => {
  assert.deepEqual(budgetWarnings({ tests: 500, durationMs: 9000 }, undefined, budget), []);
});

test('budget: a zero baseline gives no warning', () => {
  assert.deepEqual(budgetWarnings({ tests: 5, durationMs: 100 }, { tests: 0, durationMs: 0 }, budget), []);
});

test('budget: only the metrics over the threshold are warned', () => {
  const warnings = budgetWarnings({ tests: 120, durationMs: 1100 }, { tests: 100, durationMs: 1000 }, budget);
  assert.deepEqual(
    warnings.map((warning) => [warning.metric, warning.growthPercent, warning.thresholdPercent]),
    [['tests', 20, 10]],
  );
});

test('budget: growth equal to the threshold is not warned', () => {
  assert.deepEqual(budgetWarnings({ tests: 110, durationMs: 1200 }, { tests: 100, durationMs: 1000 }, budget), []);
});

test('budget: a shrinking suite is not warned', () => {
  assert.deepEqual(budgetWarnings({ tests: 50, durationMs: 100 }, { tests: 100, durationMs: 1000 }, budget), []);
});

test('budget: a declared exception is not warned', () => {
  const excepted: Budget = { ...budget, exceptions: [{ metric: 'tests', reason: 'new feature' }] };
  const warnings = budgetWarnings({ tests: 200, durationMs: 2000 }, { tests: 100, durationMs: 1000 }, excepted);
  assert.deepEqual(
    warnings.map((warning) => warning.metric),
    ['durationMs'],
  );
});

test('budget: a valid config is parsed', () => {
  const parsed = parseBudget({
    thresholds: { tests: 10, durationMs: 20 },
    exceptions: [{ metric: 'tests', reason: 'new feature' }],
  });
  assert.deepEqual(parsed, {
    ok: true,
    budget: { thresholds: { tests: 10, durationMs: 20 }, exceptions: [{ metric: 'tests', reason: 'new feature' }] },
  });
});

test('budget: an invalid config is reported as invalid', () => {
  const invalid = [
    undefined,
    {},
    { thresholds: { tests: 10 }, exceptions: [] },
    { thresholds: { tests: 'ten', durationMs: 20 }, exceptions: [] },
    { thresholds: { tests: -1, durationMs: 20 }, exceptions: [] },
    { thresholds: { tests: 10, durationMs: 20 }, exceptions: [{ metric: 'tests', reason: '' }] },
    { thresholds: { tests: 10, durationMs: 20 }, exceptions: [{ metric: 'loc', reason: 'x' }] },
  ];
  for (const value of invalid) {
    assert.deepEqual(parseBudget(value), { ok: false, error: 'invalid-budget' });
  }
});
