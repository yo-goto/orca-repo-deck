import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { dragColumn, lanesColumn } from '../../src/core/panel/place';
import { parsePrefs } from '../../src/core/panel/prefs';

const drag = fc.record({
  start: fc.integer({ min: 0, max: 2000 }),
  moved: fc.integer({ min: -3000, max: 3000 }),
  total: fc.integer({ min: 0, max: 2000 }),
  graph: fc.integer({ min: 121, max: 2000 }),
});

test('invariant: graph-column-drag-bounds: a dragged width leaves room for both columns and is read back', () => {
  fc.assert(
    fc.property(drag, (d) => {
      const width = dragColumn(d);
      if (width === undefined) return assert.ok(d.total <= 112);
      assert.ok(width >= 32 && width <= d.total - 80 && width <= d.graph);
      assert.equal(parsePrefs({ graphLanesW: width }).graphLanesW, width);
    }),
  );
});

const saved = fc.option(fc.integer({ min: 32, max: 2000 }), { nil: undefined });

test('invariant: graph-column-within-graph: the lanes column is never wider than the graph, and whole without a splitter', () => {
  fc.assert(
    fc.property(fc.integer({ min: 40, max: 2000 }), saved, (graph, width) => {
      const column = lanesColumn(graph, width);
      assert.ok(column.width <= graph);
      if (!column.resizable) assert.equal(column.width, graph);
    }),
  );
});
