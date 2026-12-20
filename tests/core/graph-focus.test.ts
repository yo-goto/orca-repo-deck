import assert from 'node:assert/strict';
import { test } from 'vitest';

import { focusScroll } from '../../src/core/graph/focus';

const view = { width: 100, height: 120, top: 48 };

test('graph focus: the node is centered across the lanes', () => {
  assert.equal(focusScroll({ cx: 204, cy: 60 }, view, 24).left, 154);
});

test('graph focus: a node near the first lane does not scroll past the start', () => {
  assert.equal(focusScroll({ cx: 12, cy: 60 }, view, 24).left, 0);
});

test('graph focus: a row already in view keeps the vertical position', () => {
  assert.equal(focusScroll({ cx: 12, cy: 60 }, view, 24).top, 48);
});

test('graph focus: a row above or below the view is brought to the nearest edge', () => {
  assert.equal(focusScroll({ cx: 12, cy: 12 }, view, 24).top, 0);
  assert.equal(focusScroll({ cx: 12, cy: 252 }, view, 24).top, 144);
});
