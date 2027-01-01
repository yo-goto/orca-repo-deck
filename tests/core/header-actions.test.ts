import assert from 'node:assert/strict';
import { test } from 'vitest';

import { fitActions, type FitButton } from '../../src/core/panel/header-actions';

type Key = 'search' | 'skipped' | 'hidden' | 'view';

// Display order. A lower rank folds first: hidden, skipped, view, then search.
const BUTTONS: readonly FitButton<Key>[] = [
  { key: 'search', width: 22, foldRank: 3, attention: false },
  { key: 'skipped', width: 36, foldRank: 1, attention: true },
  { key: 'hidden', width: 36, foldRank: 0, attention: false },
  { key: 'view', width: 28, foldRank: 2, attention: false },
];

const OVERFLOW = 24;
const FIXED = 100;
const ALL = FIXED + 22 + 36 + 36 + 28;

const fit = (available: number, buttons: readonly FitButton<Key>[] = BUTTONS, countSavings = 0) =>
  fitActions({ available, fixed: FIXED, countSavings, overflowWidth: OVERFLOW, buttons });

test('header actions: the overflow disappears when every button fits', () => {
  const result = fit(ALL);
  assert.deepEqual(result.visible, ['search', 'skipped', 'hidden', 'view']);
  assert.deepEqual(result.folded, []);
  assert.equal(result.overflowDot, false);
});

test('header actions: buttons fold into the overflow in priority order as the width shrinks', () => {
  // `hidden` goes first; the overflow button takes 24px of the room it frees
  assert.deepEqual(fit(ALL - 1).folded, ['hidden']);
  assert.deepEqual(fit(ALL - 36 + OVERFLOW).folded, ['hidden']);
  assert.deepEqual(fit(ALL - 36 + OVERFLOW - 1).folded, ['skipped', 'hidden']);
  assert.deepEqual(fit(ALL - 36 - 36 + OVERFLOW - 1).folded, ['skipped', 'hidden', 'view']);
  assert.deepEqual(fit(FIXED + OVERFLOW + 22 - 1).folded, ['search', 'skipped', 'hidden', 'view']);
});

test('header actions: visible and folded buttons keep the display order', () => {
  const result = fit(ALL - 36 - 36 + OVERFLOW);
  assert.deepEqual(result.visible, ['search', 'view']);
  assert.deepEqual(result.folded, ['skipped', 'hidden']);
});

test('header actions: every button folds when even the fixed part does not leave room', () => {
  const result = fit(0);
  assert.deepEqual(result.visible, []);
  assert.deepEqual(result.folded, ['search', 'skipped', 'hidden', 'view']);
});

test('header actions: the overflow shows a dot only while a folded action needs attention', () => {
  // `hidden` is folded first and does not need attention
  assert.equal(fit(ALL - 1).overflowDot, false);
  // `skipped` is folded next and does
  assert.equal(fit(ALL - 36 + OVERFLOW - 1).overflowDot, true);
  // nothing needing attention is folded when the skipped counter is absent
  const withoutSkipped = BUTTONS.filter((button) => button.key !== 'skipped');
  assert.equal(fit(0, withoutSkipped).overflowDot, false);
});

test('header actions: an absent button takes no room and is not folded', () => {
  const withoutHidden = BUTTONS.filter((button) => button.key !== 'hidden');
  const result = fit(ALL - 36, withoutHidden);
  assert.deepEqual(result.visible, ['search', 'skipped', 'view']);
  assert.deepEqual(result.folded, []);
});

test('header actions: the count shrinks before any button folds', () => {
  const saved = 20;
  const result = fit(ALL - 10, BUTTONS, saved);
  assert.equal(result.countShort, true);
  assert.deepEqual(result.folded, []);
  // one pixel short even with the short count: only now does a button fold
  const next = fit(ALL - saved - 1, BUTTONS, saved);
  assert.equal(next.countShort, true);
  assert.deepEqual(next.folded, ['hidden']);
});

test('header actions: the count keeps its full form while everything fits, and when it has no short form', () => {
  assert.equal(fit(ALL, BUTTONS, 20).countShort, false);
  assert.equal(fit(0, BUTTONS, 0).countShort, false);
});

test('header actions: with nothing fitting, the count is short and every button folded', () => {
  const result = fit(0, BUTTONS, 20);
  assert.equal(result.countShort, true);
  assert.deepEqual(result.visible, []);
});
