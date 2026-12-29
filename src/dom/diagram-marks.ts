import { changedFlowchart, type DiagramMarks, type FlowModel } from '../core/diff/diagram';

import { parseDiagram } from '../../vendor/markdown.js';

// The source of a drawn diagram, kept on its <svg> by dom/markdown.ts so that two drawings can be compared by model.
export const DIAGRAM_SOURCE = 'data-source';

export const DIAGRAM_MARKS_CSS = `
.pele-node.md-diagram-changed > :first-child { fill:var(--diff-del-mark); stroke:var(--diff-del) }
.pele-edge.md-diagram-changed path { stroke:var(--diff-del); stroke-width:3 }
.pele-edge-label.md-diagram-changed rect { fill:var(--diff-del-mark) }
.md-block.after .pele-node.md-diagram-changed > :first-child { fill:var(--diff-add-mark); stroke:var(--diff-add) }
.md-block.after .pele-edge.md-diagram-changed path { stroke:var(--diff-add) }
.md-block.after .pele-edge-label.md-diagram-changed rect { fill:var(--diff-add-mark) }
`;

const flowchartOf = (source: string | null): FlowModel | undefined => {
  if (source === null) return undefined;
  try {
    const model = parseDiagram(source);
    if (model.type !== 'flowchart') return undefined;
    return {
      nodes: Array.from(model.nodes.values(), ({ id, text, type }) => ({ id, text: text ?? '', type: type ?? '' })),
      edges: model.edges.map(({ id, start, end, text, type }) => ({
        id: id ?? '',
        start,
        end,
        text,
        type: type ?? '',
      })),
    };
  } catch {
    return undefined;
  }
};

const mark = (svg: Element, selector: string, ids: readonly string[]): void => {
  for (const el of svg.querySelectorAll(selector))
    if (ids.includes(el.getAttribute('data-id') ?? '')) el.classList.add('md-diagram-changed');
};

const apply = (svg: Element, marks: DiagramMarks): void => {
  mark(svg, '.pele-node', marks.nodes);
  mark(svg, '.pele-edge, .pele-edge-label', marks.edges);
};

const svgsOf = (el: Element): readonly Element[] => Array.from(el.querySelectorAll(`svg[${DIAGRAM_SOURCE}]`));

/**
 * Marks the changed nodes and edges of the flowcharts of an edited block, in the drawings themselves.
 * The diagrams stand for one another in order, and only when both sides have as many.
 */
export const markDiagrams = (before: Element, after: Element): void => {
  const [db, da] = [svgsOf(before), svgsOf(after)];
  if (db.length !== da.length) return;
  for (const [i, svg] of db.entries()) {
    const other = da[i];
    if (other === undefined) continue;
    const [mb, ma] = [flowchartOf(svg.getAttribute(DIAGRAM_SOURCE)), flowchartOf(other.getAttribute(DIAGRAM_SOURCE))];
    const marks = mb !== undefined && ma !== undefined ? changedFlowchart(mb, ma) : undefined;
    if (marks === undefined) continue;
    apply(svg, marks.before);
    apply(other, marks.after);
  }
};
