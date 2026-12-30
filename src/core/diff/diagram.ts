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

// A message or a note. `id` is the one of its drawing (`i<n>`), which counts every entry of the model, frames of blocks included.
export type SequenceStep = {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly text: string;
  readonly type: number;
  readonly placement: number | undefined;
};

export type SequenceModel = { readonly actors: readonly SequenceActor[]; readonly steps: readonly SequenceStep[] };

/** The ids to mark on one side of a diagram. `edges` holds the messages and notes of a sequence diagram. */
export type DiagramMarks = { readonly nodes: readonly string[]; readonly edges: readonly string[] };

export type ChangedDiagram = { readonly before: DiagramMarks; readonly after: DiagramMarks };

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
