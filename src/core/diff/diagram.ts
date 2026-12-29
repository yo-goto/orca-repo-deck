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
export const MAX_DIAGRAM_ITEMS = 200;

type Item = { readonly id: string; readonly key: string };

type Side = readonly string[];

// The ids of `items` that `others` lacks, then the ones whose key differs there.
const idsOf = (items: readonly Item[], others: readonly Item[]): Side => {
  const keys = new Map(others.map(({ id, key }) => [id, key]));
  const gone = items.filter(({ id }) => !keys.has(id));
  const changed = items.filter(({ id, key }) => keys.has(id) && keys.get(id) !== key);
  return [...gone, ...changed].map(({ id }) => id);
};

const compare = (before: readonly Item[], after: readonly Item[]): readonly [Side, Side] => [
  idsOf(before, after),
  idsOf(after, before),
];

const nodeItems = (nodes: readonly FlowNode[]): readonly Item[] =>
  nodes.map(({ id, text, type }) => ({ id, key: JSON.stringify([text, type]) }));

const edgeItems = (edges: readonly FlowEdge[]): readonly Item[] =>
  edges.map(({ id, text, type }) => ({ id, key: JSON.stringify([text, type]) }));

/** The nodes and edges that differ between two flowcharts, by id; undefined when nothing differs or the diagram is too big. */
export const changedFlowchart = (before: FlowModel, after: FlowModel): ChangedDiagram | undefined => {
  const size = (m: FlowModel): number => m.nodes.length + m.edges.length;
  if (size(before) > MAX_DIAGRAM_ITEMS || size(after) > MAX_DIAGRAM_ITEMS) return undefined;
  const [nodesBefore, nodesAfter] = compare(nodeItems(before.nodes), nodeItems(after.nodes));
  const [edgesBefore, edgesAfter] = compare(edgeItems(before.edges), edgeItems(after.edges));
  const marked = nodesBefore.length + edgesBefore.length + nodesAfter.length + edgesAfter.length;
  return marked === 0
    ? undefined
    : { before: { nodes: nodesBefore, edges: edgesBefore }, after: { nodes: nodesAfter, edges: edgesAfter } };
};
