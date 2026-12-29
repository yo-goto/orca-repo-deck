import assert from 'node:assert/strict';
import { test } from 'vitest';

import { changedFlowchart, MAX_DIAGRAM_ITEMS, type FlowModel } from '../../src/core/diff/diagram';

const node = (id: string, text = id, type = 'square') => ({ id, text, type });
const edge = (start: string, end: string, text = '', type = 'arrow_point', n = 0) => ({
  id: `L_${start}_${end}_${n}`,
  start,
  end,
  text,
  type,
});

const model = (nodes: FlowModel['nodes'], edges: FlowModel['edges']): FlowModel => ({ nodes, edges });

test('diagram diff: a flowchart that did not change has nothing to mark', () => {
  const m = model([node('A'), node('B')], [edge('A', 'B')]);
  assert.equal(changedFlowchart(m, m), undefined);
});

test('diagram diff: a node whose label changed is marked on both sides', () => {
  const before = model([node('A', 'Start'), node('B')], [edge('A', 'B')]);
  const after = model([node('A', 'Begin'), node('B')], [edge('A', 'B')]);
  assert.deepEqual(changedFlowchart(before, after), {
    before: { nodes: ['A'], edges: [] },
    after: { nodes: ['A'], edges: [] },
  });
});

test('diagram diff: a node whose shape changed is marked on both sides', () => {
  const before = model([node('A', 'Go', 'square')], []);
  const after = model([node('A', 'Go', 'diamond')], []);
  assert.deepEqual(changedFlowchart(before, after)?.before.nodes, ['A']);
});

test('diagram diff: an added node and its edge are marked on the after side only', () => {
  const before = model([node('A')], []);
  const after = model([node('A'), node('B')], [edge('A', 'B')]);
  assert.deepEqual(changedFlowchart(before, after), {
    before: { nodes: [], edges: [] },
    after: { nodes: ['B'], edges: ['L_A_B_0'] },
  });
});

test('diagram diff: a removed node and its edge are marked on the before side only', () => {
  const before = model([node('A'), node('B')], [edge('A', 'B')]);
  const after = model([node('A')], []);
  assert.deepEqual(changedFlowchart(before, after), {
    before: { nodes: ['B'], edges: ['L_A_B_0'] },
    after: { nodes: [], edges: [] },
  });
});

test('diagram diff: an edge whose label changed is marked on both sides, its nodes are not', () => {
  const before = model([node('A'), node('B')], [edge('A', 'B', 'go')]);
  const after = model([node('A'), node('B')], [edge('A', 'B', 'run')]);
  assert.deepEqual(changedFlowchart(before, after), {
    before: { nodes: [], edges: ['L_A_B_0'] },
    after: { nodes: [], edges: ['L_A_B_0'] },
  });
});

test('diagram diff: moving an edge to another node is a removal and an addition', () => {
  const nodes = [node('A'), node('B'), node('C')];
  const before = model(nodes, [edge('A', 'B')]);
  const after = model(nodes, [edge('A', 'C')]);
  assert.deepEqual(changedFlowchart(before, after), {
    before: { nodes: [], edges: ['L_A_B_0'] },
    after: { nodes: [], edges: ['L_A_C_0'] },
  });
});

test('diagram diff: a flowchart with more items than the limit is not marked', () => {
  const many = (label: string) =>
    model(
      Array.from({ length: MAX_DIAGRAM_ITEMS + 1 }, (_, i) => node(`N${i}`, i === 0 ? label : 'x')),
      [],
    );
  assert.equal(changedFlowchart(many('a'), many('b')), undefined);
});
