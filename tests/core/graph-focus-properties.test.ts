import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { focusScroll, scrollToKeepRow } from '../../src/core/graph/focus';

const ROW = 24;
const nodes = fc.record({
  cx: fc.nat({ max: 2000 }),
  cy: fc.nat({ max: 500 }).map((row) => row * ROW + ROW / 2),
});
const views = fc.record({
  width: fc.integer({ min: 0, max: 400 }),
  height: fc.integer({ min: ROW, max: 800 }),
  top: fc.nat({ max: 12000 }),
});

test('invariant: graph-focus-node-in-view: the focused node and its row are inside the view', () => {
  fc.assert(
    fc.property(nodes, views, (node, view) => {
      const { left, top } = focusScroll(node, view, ROW);
      assert.ok(left >= 0 && left <= node.cx && node.cx <= left + Math.max(view.width, node.cx));
      if (view.width > 0) assert.ok(node.cx - left <= view.width);
      assert.ok(top <= node.cy - ROW / 2 && node.cy + ROW / 2 <= top + view.height);
    }),
  );
});

test('invariant: graph-focus-stable: focusing again does not move', () => {
  fc.assert(
    fc.property(nodes, views, (node, view) => {
      const first = focusScroll(node, view, ROW);
      assert.deepEqual(focusScroll(node, { ...view, top: first.top }, ROW), first);
    }),
  );
});

test('invariant: graph-row-keeps-its-place-in-the-view: the row stands as far from the top as before, unless that needs a scroll above the start', () => {
  fc.assert(
    fc.property(
      fc.nat(500),
      fc.nat(500),
      fc.nat(20000),
      fc.integer({ min: 1, max: 40 }),
      (from, to, scrollTop, rowHeight) => {
        const top = scrollToKeepRow({ from: { index: from, scrollTop }, to, rowHeight });
        assert.ok(top >= 0);
        const before = from * rowHeight - scrollTop;
        const after = to * rowHeight - top;
        assert.ok(after === before || top === 0);
        assert.equal(scrollToKeepRow({ from: { index: from, scrollTop }, to: from, rowHeight }), scrollTop);
      },
    ),
  );
});
