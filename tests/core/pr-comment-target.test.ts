import assert from 'node:assert/strict';
import { test } from 'vitest';

import { commentTarget, draftTarget, sameTarget } from '../../src/core/pr-comment-target';

test('comment target: a single line on the new side is its line number there', () => {
  assert.deepEqual(commentTarget({ start: 13, end: 13, side: 'additions' }), { type: 'lines', side: 'new', line: 13 });
});

test('comment target: a range on one side becomes its side with the first and last line', () => {
  assert.deepEqual(commentTarget({ start: 12, end: 14, side: 'additions' }), {
    type: 'lines',
    side: 'new',
    line: 14,
    startLine: 12,
  });
});

test('comment target: a range dragged upwards is the same as one dragged downwards', () => {
  assert.deepEqual(
    commentTarget({ start: 14, end: 12, side: 'additions' }),
    commentTarget({ start: 12, end: 14, side: 'additions' }),
  );
});

test('comment target: the deletions side is the old side', () => {
  assert.deepEqual(commentTarget({ start: 11, end: 13, side: 'deletions' }), {
    type: 'lines',
    side: 'old',
    line: 13,
    startLine: 11,
  });
});

test('comment target: an end side equal to the side is still one side', () => {
  assert.deepEqual(commentTarget({ start: 5, end: 6, side: 'deletions', endSide: 'deletions' }), {
    type: 'lines',
    side: 'old',
    line: 6,
    startLine: 5,
  });
});

test('comment target: a range across both sides has no target', () => {
  assert.equal(commentTarget({ start: 12, end: 12, side: 'deletions', endSide: 'additions' }), undefined);
});

test('comment target: a range without a side has no target', () => {
  assert.equal(commentTarget({ start: 3, end: 4 }), undefined);
});

test('comment target: a line that is not a positive whole number has no target', () => {
  assert.equal(commentTarget({ start: 0, end: 2, side: 'additions' }), undefined);
  assert.equal(commentTarget({ start: 1.5, end: 2, side: 'additions' }), undefined);
  assert.equal(commentTarget({ start: 1, end: Number.NaN, side: 'additions' }), undefined);
});

test('comment draft: a new target moves the box, typed or not', () => {
  const was = commentTarget({ start: 3, end: 3, side: 'additions' });
  const now = commentTarget({ start: 9, end: 10, side: 'additions' });
  assert.deepEqual(draftTarget({ shown: was, selected: now, typed: true }), now);
  assert.deepEqual(draftTarget({ shown: undefined, selected: now, typed: false }), now);
});

test('comment draft: an empty box goes away with the selection', () => {
  const was = commentTarget({ start: 3, end: 3, side: 'additions' });
  assert.equal(draftTarget({ shown: was, selected: undefined, typed: false }), undefined);
});

test('comment draft: a box with text stays where it was when the selection goes away', () => {
  const was = commentTarget({ start: 3, end: 3, side: 'additions' });
  assert.deepEqual(draftTarget({ shown: was, selected: undefined, typed: true }), was);
});

test('comment target: the same lines are the same target', () => {
  const a = commentTarget({ start: 3, end: 5, side: 'deletions' });
  assert.equal(sameTarget(a, commentTarget({ start: 5, end: 3, side: 'deletions' })), true);
  assert.equal(sameTarget(a, commentTarget({ start: 3, end: 5, side: 'additions' })), false);
  assert.equal(sameTarget(a, commentTarget({ start: 3, end: 4, side: 'deletions' })), false);
  assert.equal(sameTarget(a, commentTarget({ start: 4, end: 5, side: 'deletions' })), false);
  assert.equal(sameTarget(a, undefined), false);
  assert.equal(sameTarget(undefined, undefined), true);
});
