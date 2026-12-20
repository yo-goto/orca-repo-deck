import assert from 'node:assert/strict';
import { test } from 'vitest';

import { transitionReport } from '../fixtures/model-transition-report';

test('transitions: only observed transitions are marked visited', () => {
  const report = transitionReport([['loading / filesLoaded:current / ready']]);
  assert.ok(report.includes('| loading | filesLoaded:current | ready | visited |'));
  assert.ok(report.includes('| loading | filesFailed:current | failed | unverified |'));
  assert.equal(report.match(/\| visited \|/g)?.length, 1);
  assert.ok(!transitionReport([]).includes('| visited |'));
});
