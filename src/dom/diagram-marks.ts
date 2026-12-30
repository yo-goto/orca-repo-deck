import { changedFlowchart, type DiagramMarks, type FlowModel } from '../core/diff/diagram';

import { parseDiagram } from '../../vendor/markdown.js';

// The source of a drawn diagram, kept on its <svg> by dom/markdown.ts so that two drawings can be compared by model.
export const DIAGRAM_SOURCE = 'data-source';

// The mark names its side, not the block it sits in: the larger view holds a copy of the drawing outside the block.
// The label hides the thick line behind it, so its fill is the mark mixed onto the background, not the translucent `--diff-*-mark`.
// A larger view with `data-marks=off` shows the drawing as it was drawn: a rule that set `fill` could not be undone from there.
export const DIAGRAM_MARKS_CSS = `
.pele-node.md-diagram-del:not([data-marks=off] *) > :first-child { fill:var(--diff-del-mark); stroke:var(--diff-del) }
.pele-edge.md-diagram-del:not([data-marks=off] *) path { stroke:var(--diff-del); stroke-width:3 }
.pele-edge-label.md-diagram-del:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(--diff-del) 45%, var(--orca-background)) }
.pele-node.md-diagram-add:not([data-marks=off] *) > :first-child { fill:var(--diff-add-mark); stroke:var(--diff-add) }
.pele-edge.md-diagram-add:not([data-marks=off] *) path { stroke:var(--diff-add); stroke-width:3 }
.pele-edge-label.md-diagram-add:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(--diff-add) 45%, var(--orca-background)) }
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

type Mark = 'md-diagram-del' | 'md-diagram-add';

type Marking = { readonly selector: string; readonly ids: readonly string[]; readonly cls: Mark };

const mark = (svg: Element, { selector, ids, cls }: Marking): void => {
  for (const el of svg.querySelectorAll(selector))
    if (ids.includes(el.getAttribute('data-id') ?? '')) el.classList.add(cls);
};

const apply = (svg: Element, marks: DiagramMarks, cls: Mark): void => {
  mark(svg, { selector: '.pele-node', ids: marks.nodes, cls });
  mark(svg, { selector: '.pele-edge, .pele-edge-label', ids: marks.edges, cls });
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
    apply(svg, marks.before, 'md-diagram-del');
    apply(other, marks.after, 'md-diagram-add');
  }
};
