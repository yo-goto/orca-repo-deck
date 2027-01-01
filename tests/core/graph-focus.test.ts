import assert from 'node:assert/strict';
import { test } from 'vitest';

import { focusScroll, scrollToKeepRow } from '../../src/core/graph/focus';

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

test('graph focus: a row that moves down the list keeps its distance from the top of the view', () => {
  // The row was 3 rows down with the view at the top: 72px below the top. Now it is the 9th row.
  assert.equal(scrollToKeepRow({ from: { index: 3, scrollTop: 0 }, to: 9, rowHeight: 24 }), 144);
  // With the view scrolled by 10px it stood at 62px.
  assert.equal(scrollToKeepRow({ from: { index: 3, scrollTop: 10 }, to: 9, rowHeight: 24 }), 154);
});

test('graph focus: a row that moves up the list keeps its distance, and the view does not scroll above the start', () => {
  assert.equal(scrollToKeepRow({ from: { index: 9, scrollTop: 168 }, to: 3, rowHeight: 24 }), 24);
  assert.equal(scrollToKeepRow({ from: { index: 9, scrollTop: 0 }, to: 3, rowHeight: 24 }), 0);
});

test('graph focus: a row that stays where it is leaves the view where it is', () => {
  assert.equal(scrollToKeepRow({ from: { index: 5, scrollTop: 37 }, to: 5, rowHeight: 24 }), 37);
});
