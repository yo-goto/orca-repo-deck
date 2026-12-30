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
  shareAt,
  tagsShown,
  turnClockwise,
  withLine,
} from '../../src/core/diff/zoom-swipe';

test('swipe position: is the share of the box the pointer is past', () => {
  assert.equal(positionAt({ pointer: 150, origin: 100, length: 200 }), 25);
  assert.equal(positionAt({ pointer: 100, origin: 100, length: 200 }), 0);
  assert.equal(positionAt({ pointer: 300, origin: 100, length: 200 }), 100);
});

test('swipe position: stays at the edge when the pointer is outside the box', () => {
  assert.equal(positionAt({ pointer: 10, origin: 100, length: 200 }), 0);
  assert.equal(positionAt({ pointer: 900, origin: 100, length: 200 }), 100);
});

test('swipe position: goes to the start for a box with no length', () => {
  assert.equal(positionAt({ pointer: 50, origin: 0, length: 0 }), 0);
  assert.equal(positionAt({ pointer: 50, origin: 0, length: -3 }), 0);
});

test('swipe position: a value that is not a number does not escape', () => {
  assert.equal(clampPosition(Number.NaN), 0);
  assert.equal(clampPosition(Number.POSITIVE_INFINITY), 100);
  assert.equal(clampPosition(Number.NEGATIVE_INFINITY), 0);
});

test('swipe position: nudging stops at both ends', () => {
  assert.equal(nudge(50, 10), 60);
  assert.equal(nudge(95, 10), 100);
  assert.equal(nudge(3, -10), 0);
});

test('swipe angle: is how far clockwise After has turned from the right', () => {
  assert.deepEqual((['right', 'bottom', 'left', 'top'] as const).map(angleOf), [0, 90, 180, 270]);
});

test('swipe turn: goes a quarter clockwise, so After goes right, bottom, left, top', () => {
  assert.equal(turnClockwise('right'), 'bottom');
  assert.equal(turnClockwise('bottom'), 'left');
  assert.equal(turnClockwise('left'), 'top');
  assert.equal(turnClockwise('top'), 'right');
});

test('swipe line: is the horizontal share of the knob for a line that runs up and down', () => {
  const point = { x: 30, y: 70 };
  assert.deepEqual(
    ['right', 'left', 'bottom', 'top'].map((d) => axisOf(d as never)),
    ['horizontal', 'horizontal', 'vertical', 'vertical'],
  );
  assert.equal(lineOf('right', point), 30);
  assert.equal(lineOf('top', point), 70);
  assert.deepEqual(withLine('left', point, 10), { x: 10, y: 70 });
  assert.deepEqual(withLine('bottom', point, 120), { x: 30, y: 100 });
});

test('swipe layout: sizes the box to the larger picture and scales the other against it', () => {
  assert.deepEqual(layoutOf({ width: 200, height: 100 }, { width: 400, height: 150 }), {
    box: { width: 400, height: 150 },
    shares: { before: 0.5, after: 1 },
  });
});

test('swipe layout: takes the larger width and the larger height from different pictures', () => {
  assert.deepEqual(layoutOf({ width: 400, height: 100 }, { width: 200, height: 300 })?.box, {
    width: 400,
    height: 300,
  });
});

test('swipe layout: lets a picture of unknown size fill the box', () => {
  assert.deepEqual(layoutOf({ width: 0, height: 0 }, { width: 300, height: 200 }), {
    box: { width: 300, height: 200 },
    shares: { before: 1, after: 1 },
  });
  assert.equal(layoutOf({ width: 0, height: 0 }, { width: 0, height: 0 }), undefined);
});

test('swipe layout: a picture with a width but no height is of unknown size', () => {
  assert.deepEqual(layoutOf({ width: 500, height: 0 }, { width: 300, height: 200 }), {
    box: { width: 300, height: 200 },
    shares: { before: 1, after: 1 },
  });
});

test('swipe labels: each is shown while the line leaves room for it on its side', () => {
  const fit = { length: 400, before: 60, after: 60 };
  assert.deepEqual(tagsShown({ ...fit, direction: 'right', position: 50 }), { before: true, after: true });
  assert.deepEqual(tagsShown({ ...fit, direction: 'right', position: 0 }), { before: false, after: true });
  assert.deepEqual(tagsShown({ ...fit, direction: 'right', position: 100 }), { before: true, after: false });
  // 72 px is the least line position that leaves room for Before (60 + 2 * 6).
  assert.equal(tagsShown({ ...fit, direction: 'right', position: 17.9 }).before, false);
  assert.equal(tagsShown({ ...fit, direction: 'right', position: 18 }).before, true);
  assert.equal(tagsShown({ ...fit, direction: 'right', position: 82.1 }).after, false);
  assert.equal(tagsShown({ ...fit, direction: 'right', position: 82 }).after, true);
});

test('swipe labels: both are shown while the box has no measure', () => {
  assert.deepEqual(tagsShown({ direction: 'right', position: 0, length: 0, before: 60, after: 60 }), {
    before: true,
    after: true,
  });
});

test('swipe labels: for a line cut from the left or the top, After is on the near side', () => {
  const fit = { length: 400, before: 60, after: 60 };
  assert.deepEqual(tagsShown({ ...fit, direction: 'left', position: 0 }), { before: true, after: false });
  assert.deepEqual(tagsShown({ ...fit, direction: 'top', position: 100 }), { before: false, after: true });
  assert.deepEqual(tagsShown({ ...fit, direction: 'bottom', position: 0 }), { before: false, after: true });
});

test('swipe edge: the line is at an edge only at the start or the end of its axis', () => {
  assert.equal(lineAtEdge('right', { x: 0, y: 40 }), true);
  assert.equal(lineAtEdge('right', { x: 100, y: 40 }), true);
  assert.equal(lineAtEdge('right', { x: 50, y: 40 }), false);
  assert.equal(lineAtEdge('right', { x: 0.5, y: 40 }), false);
});

test('swipe edge: only the share along the axis of the direction counts', () => {
  assert.equal(lineAtEdge('right', { x: 50, y: 0 }), false);
  assert.equal(lineAtEdge('bottom', { x: 0, y: 50 }), false);
  assert.equal(lineAtEdge('bottom', { x: 50, y: 100 }), true);
  assert.equal(lineAtEdge('left', { x: 0, y: 50 }), true);
  assert.equal(lineAtEdge('top', { x: 50, y: 0 }), true);
});

test('swipe share: goes past the box instead of stopping at its edge', () => {
  assert.equal(shareAt({ pointer: 50, origin: 100, length: 200 }), -25);
  assert.equal(shareAt({ pointer: 500, origin: 100, length: 200 }), 200);
  assert.equal(shareAt({ pointer: 50, origin: 0, length: 0 }), 0);
});
