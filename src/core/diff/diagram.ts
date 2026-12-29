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

/** The ids to mark on one side of a diagram. */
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
