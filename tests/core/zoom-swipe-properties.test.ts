import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  clampPosition,
  clipOf,
  layoutOf,
  nudge,
  positionAt,
  tagsShown,
  turnClockwise,
} from '../../src/core/diff/zoom-swipe';

const anyNumber = fc.oneof(fc.double({ noNaN: false }), fc.integer(), fc.constantFrom(0, -0, Infinity, -Infinity));
const inRange = (n: number): boolean => n >= 0 && n <= 100;

test('invariant: swipe-position-stays-in-range: the line is within 0 to 100 for any pointer, box and step', () => {
  fc.assert(
    fc.property(anyNumber, anyNumber, anyNumber, anyNumber, (pointer, origin, length, by) => {
      assert.equal(inRange(positionAt({ pointer, origin, length })), true);
      assert.equal(inRange(clampPosition(pointer)), true);
      assert.equal(inRange(nudge(clampPosition(origin), by)), true);
    }),
  );
});

test('invariant: swipe-position-is-monotonic-in-pointer: moving the pointer on never moves the line back', () => {
  fc.assert(
    fc.property(
      fc.double({ min: -1e4, max: 1e4, noNaN: true }),
      fc.double({ min: -1e4, max: 1e4, noNaN: true }),
      fc.double({ min: 1, max: 1e4, noNaN: true }),
      fc.double({ min: -1e4, max: 1e4, noNaN: true }),
      (a, b, length, origin) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        assert.equal(
          positionAt({ pointer: low, origin, length }) <= positionAt({ pointer: high, origin, length }),
          true,
        );
      },
    ),
  );
});

test('invariant: swipe-clip-matches-position: the clip never names a share outside the box', () => {
  fc.assert(
    fc.property(fc.constantFrom('right', 'bottom', 'left', 'top'), anyNumber, (direction, position) => {
      const shares = [...clipOf(direction, { x: position, y: position }).matchAll(/([\d.e+-]+)%/g)].map((m) =>
        Number(m[1]),
      );
      assert.equal(shares.length, 1);
      assert.equal(shares.every(inRange), true);
    }),
  );
});

test('invariant: swipe-layout-fits-both-pictures: both pictures fit the box and the larger one fills its width', () => {
  const side = fc.record({ width: fc.integer({ min: 0, max: 5000 }), height: fc.integer({ min: 0, max: 5000 }) });
  fc.assert(
    fc.property(side, side, (before, after) => {
      const layout = layoutOf(before, after);
      if (!layout) return;
      for (const [size, share] of [
        [before, layout.shares.before],
        [after, layout.shares.after],
      ] as const) {
        assert.equal(share > 0 && share <= 1, true);
        if (size.width > 0 && size.height > 0) {
          assert.equal(size.width <= layout.box.width && size.height <= layout.box.height, true);
          assert.equal(Math.abs(share * layout.box.width - size.width) < 1e-6, true);
        }
      }
      assert.equal(Math.max(layout.shares.before, layout.shares.after), 1);
    }),
  );
});

test('invariant: swipe-labels-follow-the-line: moving the line on never brings back the Before label or hides the After label', () => {
  const size = fc.integer({ min: 0, max: 300 });
  fc.assert(
    fc.property(
      fc.double({ min: 0, max: 100, noNaN: true }),
      fc.double({ min: 0, max: 100, noNaN: true }),
      fc.integer({ min: 1, max: 2000 }),
      size,
      size,
      (a, b, length, before, after) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        const at = (position: number) => tagsShown({ direction: 'right', position, length, before, after });
        // Before needs room on the left, so it appears as the line goes on; After is the other way round.
        assert.equal(!at(low).before || at(high).before, true);
        assert.equal(!at(high).after || at(low).after, true);
      },
    ),
  );
});

test('invariant: swipe-turn-comes-back-after-four: four quarter turns come back, and each turn changes the axis', () => {
  fc.assert(
    fc.property(fc.constantFrom('right', 'bottom', 'left', 'top'), (start) => {
      const turns = [start, turnClockwise(start), turnClockwise(turnClockwise(start))];
      assert.equal(turnClockwise(turnClockwise(turnClockwise(turnClockwise(start)))), start);
      assert.equal(new Set([...turns, turnClockwise(turns[2] ?? start)]).size, 4);
      assert.equal(
        (start === 'right' || start === 'left') !==
          (turnClockwise(start) === 'right' || turnClockwise(start) === 'left'),
        true,
      );
    }),
  );
});
