import assert from 'node:assert/strict';
import { test } from 'vitest';

import { hasNoSkippedLines, parseUnified } from '../../src/core/diff/diff';

const skipsNothing = (...lines: string[]) => hasNoSkippedLines(parseUnified(lines.join('\n')).rows);

test('diff lines: a whole, an added and a deleted file skip no line', () => {
  assert.equal(skipsNothing('@@ -1,2 +1,2 @@', ' one', '-two', '+TWO'), true);
  assert.equal(skipsNothing('@@ -0,0 +1,2 @@', '+one', '+two'), true);
  assert.equal(skipsNothing('@@ -1,2 +0,0 @@', '-one', '-two'), true);
});

test('diff lines: a hunk past the first line or a gap between hunks skips lines', () => {
  assert.equal(skipsNothing('@@ -10 +10 @@', '-old', '+new'), false);
  assert.equal(skipsNothing('@@ -1 +1 @@', '-a', '+b', '@@ -9 +9 @@', '-c', '+d'), false);
  assert.equal(skipsNothing('@@ -0,0 +1 @@', '+a', '@@ -5 +6 @@', '-c', '+d'), false);
});
