import {
  changedEr,
  changedFlowchart,
  changedSequence,
  type ChangedDiagram,
  type ChangedEr,
  type DiagramMarks,
  type ErMarks,
  type SequenceFrame,
} from '../core/diff/diagram';

import type { DiagramPart, ParsedDiagram } from './diagram-engine';
import { peleEngine } from './diagram-engine-pele';

const engine = peleEngine;

// The source of a drawn diagram, kept on its <svg> by dom/markdown.ts so that two drawings can be compared by model.
export const DIAGRAM_SOURCE = 'data-source';

export const DIAGRAM_MARKS_CSS = `${engine.marksCss('md-diagram-del', '--diff-del', '--diff-del-mark')}${engine.marksCss('md-diagram-add', '--diff-add', '--diff-add-mark')}
`;

const drawnOf = (source: string | null): ParsedDiagram | undefined =>
  source === null ? undefined : engine.parse(source);

const changedOf = (
  before: ParsedDiagram | undefined,
  after: ParsedDiagram | undefined,
): ChangedDiagram | ChangedEr | undefined => {
  if (before?.kind === 'flowchart' && after?.kind === 'flowchart') return changedFlowchart(before.model, after.model);
  if (before?.kind === 'sequence' && after?.kind === 'sequence') return changedSequence(before.model, after.model);
  if (before?.kind === 'er' && after?.kind === 'er') return changedEr(before.model, after.model);
  return undefined;
};

type Mark = 'md-diagram-del' | 'md-diagram-add';

type Marking = { readonly parts: readonly DiagramPart[]; readonly ids: readonly string[]; readonly cls: Mark };

const mark = (svg: Element, { parts, ids, cls }: Marking): void => {
  for (const el of parts.flatMap((part) => engine.partsOf(svg, part)))
    if (ids.includes(el.getAttribute('data-id') ?? '')) el.classList.add(cls);
};

// The drawings of the blocks carry no id: they stand for the blocks in the order Pele draws them.
// A branch is told from the label of its block by its text, because a branch without a label draws none.
const markFrames = (svg: Element, frames: readonly SequenceFrame[], { ids, cls }: Omit<Marking, 'parts'>): void => {
  const drawn = engine.partsOf(svg, 'frame');
  for (const [i, frame] of frames.entries()) {
    const labels = drawn[i] === undefined ? [] : engine.partsOf(drawn[i], 'frame-label');
    const text = (label: Element | undefined): string | undefined => label?.textContent ?? undefined;
    const last = labels[labels.length - 1];
    const own = text(last) === `[${frame.text}]` ? last : undefined;
    if (ids.includes(frame.id)) {
      if (drawn[i] !== undefined) engine.partsOf(drawn[i], 'frame-kind')[0]?.classList.add(cls);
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

const LINES: readonly DiagramPart[] = ['edge', 'edge-label'];

// A relationship is drawn under an id that ends with its position in the source, after the numbers of its entities.
const markRelationships = (svg: Element, { ids, cls }: Omit<Marking, 'parts'>): void => {
  for (const el of LINES.flatMap((part) => engine.partsOf(svg, part))) {
    const position = /_(\d+)$/.exec(el.getAttribute('data-id') ?? '')?.[1];
    if (position !== undefined && ids.includes(position)) el.classList.add(cls);
  }
};

type RowMarking = { readonly rows: ErMarks['rows']; readonly cls: Mark };

// The rows of an entity have no id: the texts of a row share their `y`, and the rows come in the order of the attributes.
const markRows = (svg: Element, { rows, cls }: RowMarking): void => {
  for (const entity of engine.partsOf(svg, 'entity')) {
    const indexes = rows
      .filter(({ entity: name }) => name === entity.getAttribute('data-id'))
      .map(({ index }) => index);
    if (indexes.length === 0) continue;
    const drawn = Map.groupBy(engine.partsOf(entity, 'er-attribute-text'), (text) => text.getAttribute('y'));
    for (const [i, row] of Array.from(drawn.values()).entries())
      if (indexes.includes(i)) for (const text of row) text.classList.add(cls);
  }
};

const apply = (svg: Element, drawn: ParsedDiagram, { marks, cls }: Application): void => {
  if (drawn.kind === 'er') {
    mark(svg, { parts: ['node'], ids: marks.nodes, cls });
    markRelationships(svg, { ids: marks.edges, cls });
    markRows(svg, { rows: 'rows' in marks ? marks.rows : [], cls });
    return;
  }
  mark(svg, { parts: ['node', 'lifeline'], ids: marks.nodes, cls });
  mark(svg, { parts: ['edge', 'edge-label', 'note'], ids: marks.edges, cls });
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
