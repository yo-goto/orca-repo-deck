import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { changedFlowchart, type FlowModel } from '../../src/core/diff/diagram';

const ids = ['A', 'B', 'C', 'D', 'E'] as const;
const labels = fc.constantFrom('one', 'two', 'three');
const kinds = fc.constantFrom('square', 'round', 'diamond');

const flowModel = fc
  .record({
    nodes: fc.uniqueArray(fc.record({ id: fc.constantFrom(...ids), text: labels, type: kinds }), {
      selector: (n) => n.id,
      maxLength: 5,
    }),
    edges: fc.uniqueArray(
      fc.record({
        start: fc.constantFrom(...ids),
        end: fc.constantFrom(...ids),
        text: fc.constantFrom('', 'go'),
        type: fc.constantFrom('arrow_point', 'arrow_open'),
      }),
      { selector: (e) => `${e.start}${e.end}`, maxLength: 6 },
    ),
  })
  .map(({ nodes, edges }): FlowModel => ({
    nodes,
    edges: edges.map((e) => ({ ...e, id: `L_${e.start}_${e.end}_0` })),
  }));

test('invariant: diagram-marks-identical-flowchart: the same flowchart has nothing marked', () => {
  fc.assert(fc.property(flowModel, (m) => assert.equal(changedFlowchart(m, m), undefined)));
});

test('invariant: diagram-marks-name-the-ids-of-their-side: a mark is an id of that side, and swapping the sides swaps the marks', () => {
  fc.assert(
    fc.property(flowModel, flowModel, (a, b) => {
      const forward = changedFlowchart(a, b);
      const backward = changedFlowchart(b, a);
      assert.deepEqual(forward === undefined, backward === undefined);
      if (forward === undefined || backward === undefined) return;
      assert.deepEqual(forward.before, backward.after);
      assert.deepEqual(forward.after, backward.before);
      for (const id of forward.before.nodes) assert.ok(a.nodes.some((n) => n.id === id));
      for (const id of forward.before.edges) assert.ok(a.edges.some((e) => e.id === id));
      for (const id of forward.after.nodes) assert.ok(b.nodes.some((n) => n.id === id));
      for (const id of forward.after.edges) assert.ok(b.edges.some((e) => e.id === id));
    }),
  );
});
