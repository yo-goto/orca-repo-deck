import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  angleOf,
  axisOf,
  clampPosition,
  layoutOf,
  lineAtEdge,
  lineOf,
  nudge,
  positionAt,
  tagsShown,
  turnClockwise,
  withLine,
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

test('invariant: swipe-angle-follows-turns: a quarter turn adds 90 degrees to the angle of After, modulo a full turn', () => {
  fc.assert(
    fc.property(fc.constantFrom('right', 'bottom', 'left', 'top'), (direction) => {
      assert.equal((angleOf(direction) + 90) % 360, angleOf(turnClockwise(direction)));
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

const directions = fc.constantFrom('right', 'bottom', 'left', 'top');

test('invariant: swipe-labels-follow-the-line: moving the line toward a label never brings it back, and away from it never hides it', () => {
  const size = fc.integer({ min: 0, max: 300 });
  fc.assert(
    fc.property(
      directions,
      fc.double({ min: 0, max: 100, noNaN: true }),
      fc.double({ min: 0, max: 100, noNaN: true }),
      fc.integer({ min: 1, max: 2000 }),
      size,
      size,
      (direction, a, b, length, before, after) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        const at = (position: number) => tagsShown({ direction, position, length, before, after });
        // With After on the far side (right, bottom) Before has room on the line's near side, which grows with the position.
        const farSide = direction === 'right' || direction === 'bottom';
        const [growing, shrinking] = farSide ? (['before', 'after'] as const) : (['after', 'before'] as const);
        assert.equal(!at(low)[growing] || at(high)[growing], true);
        assert.equal(!at(high)[shrinking] || at(low)[shrinking], true);
      },
    ),
  );
});

test('invariant: swipe-line-moves-only-its-axis: setting the line sets it within range and keeps the other share of the knob', () => {
  const share = fc.double({ min: 0, max: 100, noNaN: true });
  fc.assert(
    fc.property(directions, share, share, anyNumber, (direction, x, y, line) => {
      const moved = withLine(direction, { x, y }, line);
      assert.equal(lineOf(direction, moved), clampPosition(line));
      const across = axisOf(direction) === 'horizontal' ? 'y' : 'x';
      assert.equal(moved[across], { x, y }[across]);
    }),
  );
});

test('invariant: swipe-turn-comes-back-after-four: four quarter turns come back, and every turn changes the axis and the side', () => {
  fc.assert(
    fc.property(directions, (start) => {
      const one = turnClockwise(start);
      const two = turnClockwise(one);
      assert.equal(turnClockwise(turnClockwise(two)), start);
      assert.equal(new Set([start, one, two, turnClockwise(two)]).size, 4);
      assert.notEqual(axisOf(one), axisOf(start));
      assert.notEqual(axisOf(two), axisOf(one));
    }),
  );
});

test('invariant: swipe-edge-is-the-ends-of-the-line: the line is at an edge exactly when it is the first or last of its range, whichever share the knob has across', () => {
  const share = fc.double({ min: 0, max: 100, noNaN: true });
  fc.assert(
    fc.property(directions, share, share, (direction, x, y) => {
      const line = lineOf(direction, { x, y });
      assert.equal(lineAtEdge(direction, { x, y }), line === 0 || line === 100);
      assert.equal(lineAtEdge(direction, withLine(direction, { x, y }, 100)), true);
      assert.equal(lineAtEdge(direction, withLine(direction, { x, y }, 0)), true);
    }),
  );
});
