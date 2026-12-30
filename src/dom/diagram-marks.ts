import {
  changedFlowchart,
  changedSequence,
  type ChangedDiagram,
  type DiagramMarks,
  type FlowModel,
  type SequenceModel,
} from '../core/diff/diagram';

import { parseDiagram } from '../../vendor/markdown.js';

// The source of a drawn diagram, kept on its <svg> by dom/markdown.ts so that two drawings can be compared by model.
export const DIAGRAM_SOURCE = 'data-source';

// The mark names its side, not the block it sits in: the larger view holds a copy of the drawing outside the block.
// The label hides the thick line behind it, so its fill is the mark mixed onto the background, not the translucent `--diff-*-mark`.
// A note is drawn over the lifelines, so it is filled the same way.
// An actor figure is a circle for the head and a path for the rest: `:first-child` alone would colour the head only.
// A larger view with `data-marks=off` shows the drawing as it was drawn: a rule that set `fill` could not be undone from there.
const markRules = (cls: string, colour: string, mark: string): string => `
.pele-node.${cls}:not([data-marks=off] *) > :first-child { fill:var(${mark}); stroke:var(${colour}) }
.pele-actor.${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:2 }
.pele-edge.${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:3 }
.pele-edge-label.${cls}:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(${colour}) 45%, var(--orca-background)) }
.pele-note.${cls}:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(${colour}) 45%, var(--orca-background)); stroke:var(${colour}) }
.pele-lifeline.${cls}:not([data-marks=off] *) { stroke:var(${colour}); stroke-width:2 }`;

export const DIAGRAM_MARKS_CSS = `${markRules('md-diagram-del', '--diff-del', '--diff-del-mark')}${markRules('md-diagram-add', '--diff-add', '--diff-add-mark')}
`;

// A diagram of a kind that can be compared, read out of its source.
// oxfmt-ignore
type Drawn =
  | { readonly kind: 'flowchart'; readonly model: FlowModel }
  | { readonly kind: 'sequence'; readonly model: SequenceModel };

const drawnOf = (source: string | null): Drawn | undefined => {
  if (source === null) return undefined;
  try {
    const model = parseDiagram(source);
    if (model.type === 'flowchart')
      return {
        kind: 'flowchart',
        model: {
          nodes: Array.from(model.nodes.values(), ({ id, text, type }) => ({ id, text: text ?? '', type: type ?? '' })),
          edges: model.edges.map(({ id, start, end, text, type }) => ({
            id: id ?? '',
            start,
            end,
            text,
            type: type ?? '',
          })),
        },
      };
    if (model.type === 'sequence')
      return {
        kind: 'sequence',
        model: {
          actors: Array.from(model.actors.values(), ({ name, description, type }) => ({
            id: name,
            description,
            type,
          })),
          // The frame of a block has no ends. It stays out of the comparison but still takes a number in the drawing.
          steps: model.messages.flatMap(({ id, from, to, message, type, placement }) =>
            from === undefined || to === undefined
              ? []
              : [
                  {
                    id: `i${id}`,
                    from,
                    to,
                    text: typeof message === 'string' ? message : '',
                    type: type ?? -1,
                    placement,
                  },
                ],
          ),
        },
      };
    return undefined;
  } catch {
    return undefined;
  }
};

const changedOf = (before: Drawn | undefined, after: Drawn | undefined): ChangedDiagram | undefined => {
  if (before?.kind === 'flowchart' && after?.kind === 'flowchart') return changedFlowchart(before.model, after.model);
  if (before?.kind === 'sequence' && after?.kind === 'sequence') return changedSequence(before.model, after.model);
  return undefined;
};

type Mark = 'md-diagram-del' | 'md-diagram-add';

type Marking = { readonly selector: string; readonly ids: readonly string[]; readonly cls: Mark };

const mark = (svg: Element, { selector, ids, cls }: Marking): void => {
  for (const el of svg.querySelectorAll(selector))
    if (ids.includes(el.getAttribute('data-id') ?? '')) el.classList.add(cls);
};

const apply = (svg: Element, marks: DiagramMarks, cls: Mark): void => {
  mark(svg, { selector: '.pele-node, .pele-lifeline', ids: marks.nodes, cls });
  mark(svg, { selector: '.pele-edge, .pele-edge-label, .pele-note', ids: marks.edges, cls });
};

const svgsOf = (el: Element): readonly Element[] => Array.from(el.querySelectorAll(`svg[${DIAGRAM_SOURCE}]`));

/**
 * Marks the changed nodes and edges of the flowcharts and sequence diagrams of an edited block, in the drawings themselves.
 * The diagrams stand for one another in order, and only when both sides have as many.
 */
export const markDiagrams = (before: Element, after: Element): void => {
  const [db, da] = [svgsOf(before), svgsOf(after)];
  if (db.length !== da.length) return;
  for (const [i, svg] of db.entries()) {
    const other = da[i];
    if (other === undefined) continue;
    const marks = changedOf(drawnOf(svg.getAttribute(DIAGRAM_SOURCE)), drawnOf(other.getAttribute(DIAGRAM_SOURCE)));
    if (marks === undefined) continue;
    apply(svg, marks.before, 'md-diagram-del');
    apply(other, marks.after, 'md-diagram-add');
  }
};
