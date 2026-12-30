import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  changedEr,
  changedFlowchart,
  changedSequence,
  sequenceOf,
  type ErModel,
  type FlowModel,
  type SequenceFrame,
  type SequenceModel,
  type SequenceStatement,
} from '../../src/core/diff/diagram';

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

const sequenceModel = fc
  .record({
    actors: fc.uniqueArray(
      fc.record({ id: fc.constantFrom(...ids), description: labels, type: fc.constantFrom('participant', 'actor') }),
      { selector: (a) => a.id, maxLength: 5 },
    ),
    steps: fc.array(
      fc.record({
        from: fc.constantFrom('A', 'B'),
        to: fc.constantFrom('A', 'B'),
        text: labels,
        type: fc.constantFrom(0, 1, 2),
        placement: fc.constantFrom(undefined, 0, 2),
      }),
      { maxLength: 8 },
    ),
  })
  .map(({ actors, steps }): SequenceModel => ({ actors, steps: steps.map((s, i) => ({ ...s, id: `i${i}` })) }));

test('invariant: diagram-marks-identical-sequence: the same sequence diagram has nothing marked', () => {
  fc.assert(fc.property(sequenceModel, (m) => assert.equal(changedSequence(m, m), undefined)));
});

test('invariant: diagram-marks-sequence-name-the-ids-of-their-side: a mark is an id of that side, and swapping the sides swaps the marks', () => {
  fc.assert(
    fc.property(sequenceModel, sequenceModel, (a, b) => {
      const forward = changedSequence(a, b);
      const backward = changedSequence(b, a);
      assert.deepEqual(forward === undefined, backward === undefined);
      if (forward === undefined || backward === undefined) return;
      assert.deepEqual(forward.before.nodes, backward.after.nodes);
      assert.deepEqual(forward.after.nodes, backward.before.nodes);
      for (const id of forward.before.nodes) assert.ok(a.actors.some((n) => n.id === id));
      for (const id of forward.before.edges) assert.ok(a.steps.some((s) => s.id === id));
      for (const id of forward.after.nodes) assert.ok(b.actors.some((n) => n.id === id));
      for (const id of forward.after.edges) assert.ok(b.steps.some((s) => s.id === id));
    }),
  );
});

test('invariant: diagram-marks-sequence-insertion: a step inserted anywhere is the only step marked', () => {
  fc.assert(
    fc.property(sequenceModel, fc.nat(), (m, at) => {
      const position = at % (m.steps.length + 1);
      const inserted = { id: 'i-new', from: 'A', to: 'B', text: 'fresh', type: 0, placement: undefined };
      const after: SequenceModel = {
        ...m,
        steps: [...m.steps.slice(0, position), inserted, ...m.steps.slice(position)],
      };
      assert.deepEqual(changedSequence(m, after), {
        before: { nodes: [], edges: [] },
        after: { nodes: [], edges: ['i-new'] },
      });
    }),
  );
});

type Shape = { readonly open: number; readonly split: number | undefined; readonly close: number };

// loop, alt, opt, par, critical and break, with the numbers Pele gives to the lines of each
const SHAPES: readonly Shape[] = [
  { open: 10, split: undefined, close: 11 },
  { open: 12, split: 13, close: 14 },
  { open: 15, split: undefined, close: 16 },
  { open: 19, split: 20, close: 21 },
  { open: 27, split: 28, close: 29 },
  { open: 30, split: undefined, close: 31 },
];

type Part = { readonly text: string; readonly body: readonly Tree[] };

// oxfmt-ignore
type Tree =
  | { readonly kind: 'message' }
  | { readonly kind: 'block'; readonly shape: Shape; readonly first: Part; readonly branches: readonly Part[] };

const bodies = (depth: number): fc.Arbitrary<readonly Tree[]> => {
  const message = fc.constant<Tree>({ kind: 'message' });
  if (depth === 0) return fc.array(message, { maxLength: 3 });
  const part = fc.record({ text: labels, body: bodies(depth - 1) });
  const block = fc
    .record({ shape: fc.constantFrom(...SHAPES), first: part, branches: fc.array(part, { maxLength: 2 }) })
    .map(({ shape, first, branches }): Tree => ({
      kind: 'block',
      shape,
      first,
      branches: shape.split === undefined ? [] : branches,
    }));
  return fc.array(fc.oneof(message, block), { maxLength: 3 });
};

type Laid = {
  readonly statements: readonly SequenceStatement[];
  readonly frames: readonly SequenceFrame[];
  readonly next: number;
};

const statementAt = (id: number, type: number, text: string, ends?: readonly [string, string]): SequenceStatement => ({
  id: String(id),
  from: ends?.[0],
  to: ends?.[1],
  text,
  type,
  placement: undefined,
});

// Lays a tree out as the statements of Pele, and lists the blocks by the order they close with a recursion
// that does not use a stack: the blocks inside a block come before it.
const lay = (trees: readonly Tree[], from: number): Laid =>
  trees.reduce<Laid>(
    ({ statements, frames, next }, tree) => {
      if (tree.kind === 'message')
        return { statements: [...statements, statementAt(next, 0, 'm', ['A', 'B'])], frames, next: next + 1 };
      const { shape, first, branches } = tree;
      const opened = [statementAt(next, shape.open, first.text)];
      const inner = lay(first.body, next + 1);
      const split = branches.reduce<Laid & { readonly ids: readonly SequenceFrame['branches'][number][] }>(
        (acc, branch) => {
          const id = acc.next;
          const body = lay(branch.body, id + 1);
          return {
            statements: [...acc.statements, statementAt(id, shape.split ?? 0, branch.text), ...body.statements],
            frames: [...acc.frames, ...body.frames],
            next: body.next,
            ids: [...acc.ids, { id: `i${id}`, text: branch.text }],
          };
        },
        { statements: [], frames: [], next: inner.next, ids: [] },
      );
      const closed = statementAt(split.next, shape.close, '');
      return {
        statements: [...statements, ...opened, ...inner.statements, ...split.statements, closed],
        frames: [
          ...frames,
          ...inner.frames,
          ...split.frames,
          { id: `i${next}`, text: first.text, branches: split.ids },
        ],
        next: split.next + 1,
      };
    },
    { statements: [], frames: [], next: from },
  );

test('invariant: sequence-blocks-in-closing-order: the blocks of a sequence diagram come as Pele draws them, and only the lines that open or split one are kept', () => {
  fc.assert(
    fc.property(bodies(3), (trees) => {
      const { statements, frames } = lay(trees, 0);
      const read = sequenceOf([], statements);
      assert.deepEqual(read.frames, frames);
      const closes = SHAPES.map((shape) => shape.close);
      assert.deepEqual(
        read.model.steps.map(({ id }) => id),
        statements.filter(({ type }) => !closes.includes(type)).map(({ id }) => `i${id}`),
      );
    }),
  );
});

const erModel = fc
  .record({
    entities: fc.uniqueArray(
      fc.record({
        name: fc.constantFrom(...ids),
        attributes: fc.array(
          fc.record({
            type: fc.constantFrom('int', 'string'),
            name: fc.constantFrom('id', 'name', 'note'),
            keys: fc.constantFrom([], ['PK']),
          }),
          { maxLength: 4 },
        ),
      }),
      { selector: (e) => e.name, maxLength: 5 },
    ),
    relationships: fc.array(
      fc.record({
        entityA: fc.constantFrom(...ids),
        role: fc.constantFrom('has', 'owns'),
        entityB: fc.constantFrom(...ids),
        cardA: fc.constantFrom('ONLY_ONE', 'ZERO_OR_MORE'),
        relType: fc.constantFrom('IDENTIFYING', 'NON_IDENTIFYING'),
        cardB: fc.constantFrom('ONLY_ONE', 'ONE_OR_MORE'),
      }),
      { maxLength: 5 },
    ),
  })
  .map((m): ErModel => m);

test('invariant: diagram-marks-identical-er: the same ER diagram has nothing marked', () => {
  fc.assert(fc.property(erModel, (m) => assert.equal(changedEr(m, m), undefined)));
});

test('invariant: diagram-marks-er-name-the-parts-of-their-side: a mark names an entity, a relationship or a row of that side, and swapping the sides swaps how many are marked', () => {
  fc.assert(
    fc.property(erModel, erModel, (a, b) => {
      const forward = changedEr(a, b);
      const backward = changedEr(b, a);
      assert.deepEqual(forward === undefined, backward === undefined);
      if (forward === undefined || backward === undefined) return;
      // the entities are told by their names, so they swap exactly; which of two equal attributes or relationships the
      // comparison keeps is its own choice, so only how many of them are marked swaps
      assert.deepEqual(forward.before.nodes, backward.after.nodes);
      assert.deepEqual(forward.after.nodes, backward.before.nodes);
      assert.deepEqual(
        [
          forward.before.edges.length,
          forward.before.rows.length,
          forward.after.edges.length,
          forward.after.rows.length,
        ],
        [
          backward.after.edges.length,
          backward.after.rows.length,
          backward.before.edges.length,
          backward.before.rows.length,
        ],
      );
      for (const [marks, model] of [
        [forward.before, a],
        [forward.after, b],
      ] as const) {
        for (const name of marks.nodes) assert.ok(model.entities.some((e) => e.name === name));
        for (const position of marks.edges) assert.ok(Number(position) < model.relationships.length);
        for (const { entity, index } of marks.rows)
          assert.ok(index < (model.entities.find((e) => e.name === entity)?.attributes.length ?? 0));
      }
    }),
  );
});

test('invariant: diagram-marks-er-insertion: a relationship put in the middle is the only one marked, and an entity put in front marks nothing but itself', () => {
  fc.assert(
    fc.property(erModel, fc.nat(), fc.constantFrom('new-role', 'other'), (m, at, role) => {
      const position = at % (m.relationships.length + 1);
      const inserted = {
        entityA: 'A',
        role,
        entityB: 'B',
        cardA: 'ONLY_ONE',
        relType: 'IDENTIFYING',
        cardB: 'ONLY_ONE',
      };
      const after = {
        ...m,
        relationships: [...m.relationships.slice(0, position), inserted, ...m.relationships.slice(position)],
      };
      const marks = changedEr(m, after);
      assert.deepEqual(marks?.before.edges, []);
      assert.equal(marks?.after.edges.length, 1);
      const entity = { name: 'Z', attributes: [] };
      assert.deepEqual(changedEr(m, { ...m, entities: [entity, ...m.entities] }), {
        before: { nodes: [], edges: [], rows: [] },
        after: { nodes: ['Z'], edges: [], rows: [] },
      });
    }),
  );
});
