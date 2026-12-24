import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { commentTarget } from '../../src/core/pr-comment-target';

const side = fc.option(fc.constantFrom('deletions' as const, 'additions' as const), { nil: undefined });
const line = fc.oneof(fc.integer({ min: -3, max: 50 }), fc.double({ noNaN: false }));

test('invariant: comment-target-total: converting any range returns a target on one side or nothing and never throws', () => {
  fc.assert(
    fc.property(line, line, side, side, (start, end, s, endSide) => {
      const target = commentTarget({
        start,
        end,
        ...(s === undefined ? {} : { side: s }),
        ...(endSide === undefined ? {} : { endSide }),
      });
      if (target === undefined) return;
      assert.ok(target.line >= 1 && Number.isSafeInteger(target.line));
      assert.ok(
        target.startLine === undefined ||
          (Number.isSafeInteger(target.startLine) && target.startLine >= 1 && target.startLine < target.line),
      );
      assert.ok(endSide === undefined || endSide === s);
    }),
  );
});
