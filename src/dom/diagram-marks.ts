import {
  changedEr,
  changedFlowchart,
  changedSequence,
  erOf,
  sequenceOf,
  type ChangedDiagram,
  type ChangedEr,
  type DiagramMarks,
  type ErMarks,
  type ErModel,
  type FlowModel,
  type SequenceFrame,
  type SequenceModel,
} from '../core/diff/diagram';

import { parseDiagram } from '../../vendor/markdown.js';

// The source of a drawn diagram, kept on its <svg> by dom/markdown.ts so that two drawings can be compared by model.
export const DIAGRAM_SOURCE = 'data-source';

// The mark names its side, not the block it sits in: the larger view holds a copy of the drawing outside the block.
// A shape (a node, a participant, a note, the tab of a block) is filled and outlined; a line (an edge, a message, a lifeline) is
// coloured and thickened; text on its own (the label of an edge or a message, the label of a block) is coloured. The text takes the
// colour mixed toward the foreground, so that it reads on a light and a dark page alike.
// A note is drawn over the lifelines, so it is filled with an opaque mix of the colour and the background.
// An actor figure is a circle for the head and a path for the rest: `:first-child` alone would colour the head only.
// The tab of a block is the rect right before the text of its kind.
// An attribute of an entity is drawn as texts with no element around them, so a changed row is coloured as text.
// The marks of the cardinality of a relationship take the colour of its line but not its thickness, which would blur them: the
// rule is for the edges of ER diagrams, because the arrowheads of the others are drawn with the same class and stay thick.
// A larger view with `data-marks=off` shows the drawing as it was drawn: a rule that set `fill` could not be undone from there.
const markRules = (cls: string, colour: string, mark: string): string => `
.pele-node.${cls}:not([data-marks=off] *) > :first-child { fill:var(${mark}); stroke:var(${colour}) }
.pele-actor.${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:2 }
.pele-edge.${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:3 }
.pele-edge-label.${cls}:not([data-marks=off] *) text { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
.pele-frame-label.${cls}:not([data-marks=off] *) { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
rect:has(+ .pele-frame-kind.${cls}):not([data-marks=off] *) { fill:var(${mark}); stroke:var(${colour}) }
.pele-note.${cls}:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(${colour}) 45%, var(--orca-background)); stroke:var(${colour}) }
.pele-lifeline.${cls}:not([data-marks=off] *) { stroke:var(${colour}); stroke-width:2 }
.pele-er-attributes text.${cls}:not([data-marks=off] *) { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
.pele-edge.${cls}[class*=pele-er-]:not([data-marks=off] *) .pele-marker { stroke-width:inherit }`;

export const DIAGRAM_MARKS_CSS = `${markRules('md-diagram-del', '--diff-del', '--diff-del-mark')}${markRules('md-diagram-add', '--diff-add', '--diff-add-mark')}
`;

// A diagram of a kind that can be compared, read out of its source.
// oxfmt-ignore
type Drawn =
  | { readonly kind: 'flowchart'; readonly model: FlowModel }
  | { readonly kind: 'sequence'; readonly model: SequenceModel; readonly frames: readonly SequenceFrame[] }
  | { readonly kind: 'er'; readonly model: ErModel };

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
    if (model.type === 'sequence') {
      const actors = Array.from(model.actors.values(), ({ name, description, type }) => ({
        id: name,
        description,
        type,
      }));
      const entries = model.messages.map(({ id, from, to, message, type, placement }) => ({
        id,
        from,
        to,
        text: typeof message === 'string' ? message : '',
        type: type ?? -1,
        placement,
      }));
      return { kind: 'sequence', ...sequenceOf(actors, entries) };
    }
    if (model.type === 'er') {
      const entities = Array.from(model.entities, ([name, { id, attributes }]) => ({ name, id, attributes }));
      return { kind: 'er', model: erOf(entities, model.relationships) };
    }
    return undefined;
  } catch {
    return undefined;
  }
};

const changedOf = (before: Drawn | undefined, after: Drawn | undefined): ChangedDiagram | ChangedEr | undefined => {
  if (before?.kind === 'flowchart' && after?.kind === 'flowchart') return changedFlowchart(before.model, after.model);
  if (before?.kind === 'sequence' && after?.kind === 'sequence') return changedSequence(before.model, after.model);
  if (before?.kind === 'er' && after?.kind === 'er') return changedEr(before.model, after.model);
  return undefined;
};

type Mark = 'md-diagram-del' | 'md-diagram-add';

type Marking = { readonly selector: string; readonly ids: readonly string[]; readonly cls: Mark };

const mark = (svg: Element, { selector, ids, cls }: Marking): void => {
  for (const el of svg.querySelectorAll(selector))
    if (ids.includes(el.getAttribute('data-id') ?? '')) el.classList.add(cls);
};

// The drawings of the blocks carry no id: they stand for the blocks in the order Pele draws them.
// A branch is told from the label of its block by its text, because a branch without a label draws none.
const markFrames = (svg: Element, frames: readonly SequenceFrame[], { ids, cls }: Omit<Marking, 'selector'>): void => {
  const drawn = Array.from(svg.querySelectorAll('.pele-frame'));
  for (const [i, frame] of frames.entries()) {
    const labels = Array.from(drawn[i]?.querySelectorAll('.pele-frame-label') ?? []);
    const text = (label: Element | undefined): string | undefined => label?.textContent ?? undefined;
    const last = labels[labels.length - 1];
    const own = text(last) === `[${frame.text}]` ? last : undefined;
    if (ids.includes(frame.id)) {
      drawn[i]?.querySelector('.pele-frame-kind')?.classList.add(cls);
      own?.classList.add(cls);
    }
    const rest = own === undefined ? labels : labels.slice(0, -1);
    let next = 0;
    for (const branch of frame.branches) {
      const at = rest.findIndex((label, k) => k >= next && text(label) === `[${branch.text}]`);
      if (at < 0) continue;
      next = at + 1;
      if (ids.includes(branch.id)) rest[at]?.classList.add(cls);
    }
  }
};

type Application = { readonly marks: DiagramMarks | ErMarks; readonly cls: Mark };

// A relationship is drawn under an id that ends with its position in the source, after the numbers of its entities.
const markRelationships = (svg: Element, { ids, cls }: Omit<Marking, 'selector'>): void => {
  for (const el of svg.querySelectorAll('.pele-edge, .pele-edge-label')) {
    const position = /_(\d+)$/.exec(el.getAttribute('data-id') ?? '')?.[1];
    if (position !== undefined && ids.includes(position)) el.classList.add(cls);
  }
};

type RowMarking = { readonly rows: ErMarks['rows']; readonly cls: Mark };

// The rows of an entity have no id: the texts of a row share their `y`, and the rows come in the order of the attributes.
const markRows = (svg: Element, { rows, cls }: RowMarking): void => {
  for (const entity of svg.querySelectorAll('.pele-node.pele-entity')) {
    const indexes = rows
      .filter(({ entity: name }) => name === entity.getAttribute('data-id'))
      .map(({ index }) => index);
    if (indexes.length === 0) continue;
    const drawn = Array.from(entity.querySelectorAll('.pele-er-attributes text')).reduce<Element[][]>((lines, text) => {
      const last = lines[lines.length - 1];
      if (last?.[0]?.getAttribute('y') === text.getAttribute('y')) last.push(text);
      else lines.push([text]);
      return lines;
    }, []);
    for (const [i, row] of drawn.entries()) if (indexes.includes(i)) for (const t of row) t.classList.add(cls);
  }
};

const apply = (svg: Element, drawn: Drawn, { marks, cls }: Application): void => {
  if (drawn.kind === 'er') {
    mark(svg, { selector: '.pele-node', ids: marks.nodes, cls });
    markRelationships(svg, { ids: marks.edges, cls });
    markRows(svg, { rows: 'rows' in marks ? marks.rows : [], cls });
    return;
  }
  mark(svg, { selector: '.pele-node, .pele-lifeline', ids: marks.nodes, cls });
  mark(svg, { selector: '.pele-edge, .pele-edge-label, .pele-note', ids: marks.edges, cls });
  if (drawn.kind === 'sequence') markFrames(svg, drawn.frames, { ids: marks.edges, cls });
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
    const [drawnBefore, drawnAfter] = [
      drawnOf(svg.getAttribute(DIAGRAM_SOURCE)),
      drawnOf(other.getAttribute(DIAGRAM_SOURCE)),
    ];
    const marks = changedOf(drawnBefore, drawnAfter);
    if (marks === undefined || drawnBefore === undefined || drawnAfter === undefined) continue;
    apply(svg, drawnBefore, { marks: marks.before, cls: 'md-diagram-del' });
    apply(other, drawnAfter, { marks: marks.after, cls: 'md-diagram-add' });
  }
};
