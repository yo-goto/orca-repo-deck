import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { hasNoSkippedLines, parseUnified } from '../../src/core/diff/diff';

const marks = fc.array(fc.constantFrom(' ', '-', '+'), { minLength: 1, maxLength: 20 });

const hunk = (body: readonly string[], oldStart: number, newStart: number): string =>
  [`@@ -${oldStart} +${newStart} @@`, ...body.map((mark, i) => `${mark}line ${i}`)].join('\n');

test('invariant: diff-skipped-lines-detected: only hunks that start a file and follow on skip no line', () => {
  fc.assert(
    fc.property(marks, marks, fc.integer({ min: 1, max: 50 }), (first, second, gap) => {
      const olds = first.filter((m) => m !== '+').length;
      const news = first.filter((m) => m !== '-').length;
      const next = (skip: number) => `${hunk(first, 1, 1)}\n${hunk(second, olds + 1 + skip, news + 1 + skip)}`;
      assert.equal(hasNoSkippedLines(parseUnified(next(0)).rows), true);
      assert.equal(hasNoSkippedLines(parseUnified(next(gap)).rows), false);
      assert.equal(hasNoSkippedLines(parseUnified(hunk(first, 1 + gap, 1 + gap)).rows), false);
    }),
  );
});
