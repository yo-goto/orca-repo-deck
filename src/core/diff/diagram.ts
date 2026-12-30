import { changedStrings } from './words';

// What the diagram diff reads of a Pele model, so that src/core does not depend on Pele.

export type FlowNode = { readonly id: string; readonly text: string; readonly type: string };

export type FlowEdge = {
  readonly id: string;
  readonly start: string;
  readonly end: string;
  readonly text: string;
  readonly type: string;
};

export type FlowModel = { readonly nodes: readonly FlowNode[]; readonly edges: readonly FlowEdge[] };

export type SequenceActor = { readonly id: string; readonly description: string; readonly type: string };

// A message, a note, or the line that opens or splits a block (`from` and `to` are then undefined).
// `id` is the one of its drawing (`i<n>`), which counts every statement of the model, the ends of blocks included.
export type SequenceStep = {
  readonly id: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly text: string;
  readonly type: number;
  readonly placement: number | undefined;
};

export type SequenceModel = { readonly actors: readonly SequenceActor[]; readonly steps: readonly SequenceStep[] };

export type ErAttribute = { readonly type: string; readonly name: string; readonly keys: readonly string[] };

export type ErEntity = { readonly name: string; readonly attributes: readonly ErAttribute[] };

// `entityA` and `entityB` are entity names, `cardA` and `cardB` the marks of Pele (`ZERO_OR_MORE`) and `relType` the line.
export type ErRelationship = {
  readonly entityA: string;
  readonly role: string;
  readonly entityB: string;
  readonly cardA: string;
  readonly relType: string;
  readonly cardB: string;
};

export type ErModel = { readonly entities: readonly ErEntity[]; readonly relationships: readonly ErRelationship[] };

/** The ids to mark on one side of a diagram. `edges` holds the messages and notes of a sequence diagram. */
export type DiagramMarks = { readonly nodes: readonly string[]; readonly edges: readonly string[] };

export type ChangedDiagram = { readonly before: DiagramMarks; readonly after: DiagramMarks };

/** A row of the attributes of an entity, counted from the top. */
export type AttributeRow = { readonly entity: string; readonly index: number };

/** `nodes` holds the names of the entities, and `edges` the positions of the relationships in the source (`"0"`, `"1"`…). */
export type ErMarks = DiagramMarks & { readonly rows: readonly AttributeRow[] };

type ChangedRows = { readonly before: readonly AttributeRow[]; readonly after: readonly AttributeRow[] };

export type ChangedEr = { readonly before: ErMarks; readonly after: ErMarks };

// A diagram with more nodes and edges than this is marked as a whole block only.
export const MAX_DIAGRAM_PARTS = 200;

type Keyed = { readonly id: string; readonly key: string };

type Side = readonly string[];

// The ids of `items` that `others` lacks, then the ones whose key differs there.
const idsOf = (parts: readonly Keyed[], others: readonly Keyed[]): Side => {
  const keys = new Map(others.map(({ id, key }) => [id, key]));
  const gone = parts.filter(({ id }) => !keys.has(id));
  const changed = parts.filter(({ id, key }) => keys.has(id) && keys.get(id) !== key);
  return [...gone, ...changed].map(({ id }) => id);
};

const compare = (before: readonly Keyed[], after: readonly Keyed[]): readonly [Side, Side] => [
  idsOf(before, after),
  idsOf(after, before),
];

const keyedNodes = (nodes: readonly FlowNode[]): readonly Keyed[] =>
  nodes.map(({ id, text, type }) => ({ id, key: JSON.stringify([text, type]) }));

const keyedEdges = (edges: readonly FlowEdge[]): readonly Keyed[] =>
  edges.map(({ id, text, type }) => ({ id, key: JSON.stringify([text, type]) }));

const keyedActors = (actors: readonly SequenceActor[]): readonly Keyed[] =>
  actors.map(({ id, description, type }) => ({ id, key: JSON.stringify([description, type]) }));

const stepKey = ({ from, to, text, type, placement }: SequenceStep): string =>
  JSON.stringify([from, to, text, type, placement]);

/** A statement of the model of Pele, as it comes: `id` is the one in the model, without the `i` of the drawing. */
export type SequenceStatement = {
  readonly id: string;
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly text: string;
  readonly type: number;
  readonly placement: number | undefined;
};

/** A block as drawn, with the lines that split it: `loop`, `alt` and `else`, `opt`, `par` and `and`, `critical` and `option`, `break`. */
export type SequenceFrame = {
  readonly id: string;
  readonly text: string;
  readonly branches: readonly { readonly id: string; readonly text: string }[];
};

// The numbers Pele gives to the lines of a block, which tests/core/diagram-model.test.ts holds to what it parses.
const OPENS_BLOCK: readonly number[] = [10, 12, 15, 19, 27, 30];
const SPLITS_BLOCK: readonly number[] = [13, 20, 28];
const CLOSES_BLOCK: readonly number[] = [11, 14, 16, 21, 29, 31];

const isBlockLine = (type: number): boolean => OPENS_BLOCK.includes(type) || SPLITS_BLOCK.includes(type);

type Open = { readonly id: string; readonly text: string; readonly branches: SequenceFrame['branches'] };

/**
 * The steps to compare, and the blocks in the order Pele draws them (the order they close).
 * The ends of blocks, activations and the like have no drawing to mark, so they are left out.
 */
export const sequenceOf = (
  actors: readonly SequenceActor[],
  statements: readonly SequenceStatement[],
): { readonly model: SequenceModel; readonly frames: readonly SequenceFrame[] } => {
  const steps = statements
    .filter(({ type, from, to }) => isBlockLine(type) || (from !== undefined && to !== undefined))
    .map((entry): SequenceStep => ({ ...entry, id: `i${entry.id}` }));
  const { frames } = statements.reduce<{ readonly open: readonly Open[]; readonly frames: readonly SequenceFrame[] }>(
    ({ open, frames: done }, { id, type, text }) => {
      const drawn = `i${id}`;
      if (OPENS_BLOCK.includes(type)) return { open: [...open, { id: drawn, text, branches: [] }], frames: done };
      const top = open[open.length - 1];
      if (top === undefined) return { open, frames: done };
      if (SPLITS_BLOCK.includes(type))
        return {
          open: [...open.slice(0, -1), { ...top, branches: [...top.branches, { id: drawn, text }] }],
          frames: done,
        };
      return CLOSES_BLOCK.includes(type) ? { open: open.slice(0, -1), frames: [...done, top] } : { open, frames: done };
    },
    { open: [], frames: [] },
  );
  return { model: { actors, steps }, frames };
};

const sequenceSize = (m: SequenceModel): number => m.actors.length + m.steps.length;

const idsAt = (steps: readonly SequenceStep[], indexes: readonly number[]): Side =>
  steps.filter((_, i) => indexes.includes(i)).map(({ id }) => id);

/** The nodes and edges that differ between two flowcharts, by id; undefined when nothing differs or the diagram is too big. */
export const changedFlowchart = (before: FlowModel, after: FlowModel): ChangedDiagram | undefined => {
  const size = (m: FlowModel): number => m.nodes.length + m.edges.length;
  if (size(before) > MAX_DIAGRAM_PARTS || size(after) > MAX_DIAGRAM_PARTS) return undefined;
  const [nodesBefore, nodesAfter] = compare(keyedNodes(before.nodes), keyedNodes(after.nodes));
  const [edgesBefore, edgesAfter] = compare(keyedEdges(before.edges), keyedEdges(after.edges));
  const marked = nodesBefore.length + edgesBefore.length + nodesAfter.length + edgesAfter.length;
  return marked === 0
    ? undefined
    : { before: { nodes: nodesBefore, edges: edgesBefore }, after: { nodes: nodesAfter, edges: edgesAfter } };
};

/**
 * The participants, messages and notes that differ between two sequence diagrams; undefined when nothing differs or the diagram is too big.
 * Steps are compared as a list, never by id, so that a step inserted in the middle does not mark the ones after it.
 */
export const changedSequence = (before: SequenceModel, after: SequenceModel): ChangedDiagram | undefined => {
  if (sequenceSize(before) > MAX_DIAGRAM_PARTS || sequenceSize(after) > MAX_DIAGRAM_PARTS) return undefined;
  const [actorsBefore, actorsAfter] = compare(keyedActors(before.actors), keyedActors(after.actors));
  const steps = changedStrings(before.steps.map(stepKey), after.steps.map(stepKey));
  if (steps === undefined) return undefined;
  const [stepsBefore, stepsAfter] = [idsAt(before.steps, steps.before), idsAt(after.steps, steps.after)];
  const marked = actorsBefore.length + stepsBefore.length + actorsAfter.length + stepsAfter.length;
  return marked === 0
    ? undefined
    : { before: { nodes: actorsBefore, edges: stepsBefore }, after: { nodes: actorsAfter, edges: stepsAfter } };
};

/** An entity of the model of Pele, as it comes: `name` is its key in the `entities` map, and `id` the one the relationships name it by. */
export type ErEntityStatement = {
  readonly name: string;
  readonly id: string;
  readonly attributes: readonly ErAttribute[];
};

/** A relationship of the model of Pele, as it comes: its ends are the `id`s of entities, which count the entities from the top. */
export type ErRelationshipStatement = {
  readonly entityA: string;
  readonly roleA: string;
  readonly entityB: string;
  readonly relSpec: { readonly cardA: string; readonly relType: string; readonly cardB: string };
};

/** Puts the names of the entities where Pele puts their ids, which change when an entity is put before the others. */
export const erOf = (
  entities: readonly ErEntityStatement[],
  statements: readonly ErRelationshipStatement[],
): ErModel => {
  const names = new Map(entities.map(({ id, name }) => [id, name]));
  const nameOf = (id: string): string => names.get(id) ?? id;
  return {
    entities: entities.map(({ name, attributes }) => ({
      name,
      attributes: attributes.map(({ type, name: attribute, keys }) => ({ type, name: attribute, keys })),
    })),
    relationships: statements.map(({ entityA, roleA, entityB, relSpec }) => ({
      entityA: nameOf(entityA),
      role: roleA,
      entityB: nameOf(entityB),
      ...relSpec,
    })),
  };
};

const erSize = (m: ErModel): number => m.entities.length + m.relationships.length;

const attributeKey = ({ type, name, keys }: ErAttribute): string => JSON.stringify([type, name, keys]);

const relationshipKey = ({ entityA, role, entityB, cardA, relType, cardB }: ErRelationship): string =>
  JSON.stringify([entityA, role, entityB, cardA, relType, cardB]);

// The rows that differ in the entities that both sides have, in the order of the entities of their own side; `undefined` when the attributes of one are too many to compare.
const changedRows = (before: readonly ErEntity[], after: readonly ErEntity[]): ChangedRows | undefined => {
  const compared = before.flatMap(({ name, attributes }) => {
    const other = after.find((e) => e.name === name);
    if (other === undefined) return [];
    return [{ name, marks: changedStrings(attributes.map(attributeKey), other.attributes.map(attributeKey)) }];
  });
  if (compared.some(({ marks }) => marks === undefined)) return undefined;
  const at = (own: readonly ErEntity[], side: 'before' | 'after'): readonly AttributeRow[] =>
    own.flatMap(({ name }) =>
      (compared.find((c) => c.name === name)?.marks?.[side] ?? []).map((index) => ({ entity: name, index })),
    );
  return { before: at(before, 'before'), after: at(after, 'after') };
};

/**
 * The entities, attribute rows and relationships that differ between two ER diagrams; undefined when nothing differs or the diagram is too big.
 * An entity is marked when it is added or removed, and a renamed one is both; the rows of the entities that both sides have are compared one by one.
 * A relationship is told by its position in the source, which is the last number of the id of its drawing.
 */
export const changedEr = (before: ErModel, after: ErModel): ChangedEr | undefined => {
  if (erSize(before) > MAX_DIAGRAM_PARTS || erSize(after) > MAX_DIAGRAM_PARTS) return undefined;
  const lacking = (entities: readonly ErEntity[], others: readonly ErEntity[]): readonly string[] =>
    entities.filter(({ name }) => !others.some((e) => e.name === name)).map(({ name }) => name);
  const rows = changedRows(before.entities, after.entities);
  const relationships = changedStrings(
    before.relationships.map(relationshipKey),
    after.relationships.map(relationshipKey),
  );
  if (rows === undefined || relationships === undefined) return undefined;
  const side = (own: ErModel, others: ErModel, side: 'before' | 'after'): ErMarks => ({
    nodes: lacking(own.entities, others.entities),
    edges: relationships[side].map(String),
    rows: rows[side],
  });
  const marks = { before: side(before, after, 'before'), after: side(after, before, 'after') };
  const empty = ({ nodes, edges, rows }: ErMarks): boolean =>
    nodes.length === 0 && edges.length === 0 && rows.length === 0;
  return empty(marks.before) && empty(marks.after) ? undefined : marks;
};
