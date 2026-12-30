import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  changedFlowchart,
  changedSequence,
  MAX_DIAGRAM_PARTS,
  type FlowModel,
  type SequenceModel,
} from '../../src/core/diff/diagram';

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

const sized = (parts: number, label: string): FlowModel => {
  const edges = Array.from({ length: Math.floor(parts / 2) }, (_, i) => edge('A', `E${i}`));
  const nodes = Array.from({ length: parts - edges.length }, (_, i) => node(`N${i}`, i === 0 ? label : 'x'));
  return model(nodes, edges);
};

test('diagram diff: a flowchart is marked up to the limit and not beyond it, counting nodes and edges together', () => {
  assert.notEqual(changedFlowchart(sized(MAX_DIAGRAM_PARTS, 'a'), sized(MAX_DIAGRAM_PARTS, 'b')), undefined);
  assert.equal(changedFlowchart(sized(MAX_DIAGRAM_PARTS + 1, 'a'), sized(MAX_DIAGRAM_PARTS + 1, 'b')), undefined);
});

test('diagram diff: one side over the limit is enough to skip the marks', () => {
  assert.equal(changedFlowchart(sized(MAX_DIAGRAM_PARTS + 1, 'a'), sized(3, 'b')), undefined);
  assert.equal(changedFlowchart(sized(3, 'a'), sized(MAX_DIAGRAM_PARTS + 1, 'b')), undefined);
});

const actor = (id: string, description = id, type = 'participant') => ({ id, description, type });
const step = (from: string, to: string, text: string, n: number, type = 0) => ({
  id: `i${n}`,
  from,
  to,
  text,
  type,
  placement: undefined,
});
const sequence = (actors: SequenceModel['actors'], steps: SequenceModel['steps']): SequenceModel => ({ actors, steps });
const ab = [actor('A'), actor('B')];

test('diagram diff: a sequence diagram that did not change has nothing to mark', () => {
  const m = sequence(ab, [step('A', 'B', 'hi', 0)]);
  assert.equal(changedSequence(m, m), undefined);
});

test('diagram diff: only the message whose text changed is marked, on each side', () => {
  const before = sequence(ab, [step('A', 'B', 'hi', 0), step('B', 'A', 'ok', 1)]);
  const after = sequence(ab, [step('A', 'B', 'hello', 0), step('B', 'A', 'ok', 1)]);
  assert.deepEqual(changedSequence(before, after), {
    before: { nodes: [], edges: ['i0'] },
    after: { nodes: [], edges: ['i0'] },
  });
});

test('diagram diff: a message inserted in the middle does not mark the ones after it', () => {
  const before = sequence(ab, [step('A', 'B', 'one', 0), step('B', 'A', 'two', 1)]);
  const after = sequence(ab, [step('A', 'B', 'one', 0), step('A', 'B', 'new', 1), step('B', 'A', 'two', 2)]);
  assert.deepEqual(changedSequence(before, after), {
    before: { nodes: [], edges: [] },
    after: { nodes: [], edges: ['i1'] },
  });
});

test('diagram diff: a removed message is marked on the before side with the id it had there', () => {
  const before = sequence(ab, [step('A', 'B', 'one', 0), step('A', 'B', 'gone', 3), step('B', 'A', 'two', 4)]);
  const after = sequence(ab, [step('A', 'B', 'one', 0), step('B', 'A', 'two', 1)]);
  assert.deepEqual(changedSequence(before, after), {
    before: { nodes: [], edges: ['i3'] },
    after: { nodes: [], edges: [] },
  });
});

test('diagram diff: a message whose arrow type or ends changed is marked', () => {
  const before = sequence(ab, [step('A', 'B', 'x', 0, 0)]);
  assert.deepEqual(changedSequence(before, sequence(ab, [step('A', 'B', 'x', 0, 1)]))?.before.edges, ['i0']);
  assert.deepEqual(changedSequence(before, sequence(ab, [step('B', 'A', 'x', 0, 0)]))?.before.edges, ['i0']);
});

test('diagram diff: a changed note is marked like a message, and the ids count the notes between', () => {
  const before = sequence(ab, [step('A', 'B', 'hi', 0), { ...step('A', 'B', 'index scan', 1, 2), placement: 2 }]);
  const after = sequence(ab, [step('A', 'B', 'hi', 0), { ...step('A', 'B', 'seq scan', 1, 2), placement: 2 }]);
  assert.deepEqual(changedSequence(before, after), {
    before: { nodes: [], edges: ['i1'] },
    after: { nodes: [], edges: ['i1'] },
  });
});

test('diagram diff: a note that moved to another side of its participant is marked', () => {
  const left = { ...step('A', 'A', 'n', 0, 2), placement: 0 };
  const right = { ...left, placement: 1 };
  assert.deepEqual(changedSequence(sequence(ab, [left]), sequence(ab, [right]))?.after.edges, ['i0']);
});

test('diagram diff: an added participant is marked on the after side only', () => {
  const before = sequence(ab, []);
  const after = sequence([...ab, actor('C')], []);
  assert.deepEqual(changedSequence(before, after), {
    before: { nodes: [], edges: [] },
    after: { nodes: ['C'], edges: [] },
  });
});

test('diagram diff: a removed participant is marked on the before side only', () => {
  const before = sequence([...ab, actor('C')], []);
  assert.deepEqual(changedSequence(before, sequence(ab, [])), {
    before: { nodes: ['C'], edges: [] },
    after: { nodes: [], edges: [] },
  });
});

test('diagram diff: a participant whose type or alias changed is marked on both sides', () => {
  const before = sequence([actor('A', 'User', 'participant'), actor('B')], []);
  const retyped = sequence([actor('A', 'User', 'actor'), actor('B')], []);
  const renamed = sequence([actor('A', 'Admin', 'participant'), actor('B')], []);
  for (const after of [retyped, renamed])
    assert.deepEqual(changedSequence(before, after), {
      before: { nodes: ['A'], edges: [] },
      after: { nodes: ['A'], edges: [] },
    });
});

test('diagram diff: a sequence diagram is marked up to the limit and not beyond it, counting participants and steps', () => {
  const steps = (n: number, text: string) =>
    Array.from({ length: n }, (_, i) => step('A', 'B', i === 0 ? text : 'x', i));
  const room = MAX_DIAGRAM_PARTS - ab.length;
  assert.notEqual(changedSequence(sequence(ab, steps(room, 'a')), sequence(ab, steps(room, 'b'))), undefined);
  assert.equal(changedSequence(sequence(ab, steps(room + 1, 'a')), sequence(ab, steps(room + 1, 'b'))), undefined);
  assert.equal(changedSequence(sequence(ab, steps(room + 1, 'a')), sequence(ab, steps(1, 'b'))), undefined);
  assert.equal(changedSequence(sequence(ab, steps(1, 'a')), sequence(ab, steps(room + 1, 'b'))), undefined);
});
