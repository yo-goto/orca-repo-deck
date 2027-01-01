import { erOf, sequenceOf } from '../core/diff/diagram';

import { parseDiagram, renderDiagram } from '../../vendor/markdown.js';

import type { DiagramEngine, DiagramPart, ParsedDiagram } from './diagram-engine';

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
// The circle of an optional end is a mark too, but not a path: the rule for the line colours paths only.
// A larger view with `data-marks=off` shows the drawing as it was drawn: a rule that set `fill` could not be undone from there.
const marksCss = (cls: string, colour: string, mark: string): string => `
[data-diagram-part=node].${cls}:not([data-marks=off] *) > :first-child { fill:var(${mark}); stroke:var(${colour}) }
.pele-actor.${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:2 }
[data-diagram-part=edge].${cls}:not([data-marks=off] *) path { stroke:var(${colour}); stroke-width:3 }
[data-diagram-part=edge-label].${cls}:not([data-marks=off] *) text { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
.pele-frame-label.${cls}:not([data-marks=off] *) { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
rect:has(+ .pele-frame-kind.${cls}):not([data-marks=off] *) { fill:var(${mark}); stroke:var(${colour}) }
.pele-note.${cls}:not([data-marks=off] *) rect { fill:color-mix(in srgb, var(${colour}) 45%, var(--orca-background)); stroke:var(${colour}) }
.pele-lifeline.${cls}:not([data-marks=off] *) { stroke:var(${colour}); stroke-width:2 }
.pele-er-attributes text.${cls}:not([data-marks=off] *) { fill:color-mix(in srgb, var(${colour}) 65%, var(--orca-foreground)) }
.pele-edge.${cls}[class*=pele-er-]:not([data-marks=off] *) .pele-marker { stroke:var(${colour}); stroke-width:inherit }`;

const parse = (source: string): ParsedDiagram | undefined => {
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

const SELECTORS: Readonly<Record<DiagramPart, string>> = {
  node: '.pele-node',
  entity: '.pele-node.pele-entity',
  lifeline: '.pele-lifeline',
  edge: '.pele-edge',
  'edge-label': '.pele-edge-label',
  note: '.pele-note',
  frame: '.pele-frame',
  'frame-kind': '.pele-frame-kind',
  'frame-label': '.pele-frame-label',
  'er-attribute-text': '.pele-er-attributes text',
};

// The rules of the marks select these parts by `data-diagram-part`, which a drawing carries from the moment it is drawn.
const TAGGED: readonly DiagramPart[] = ['node', 'edge', 'edge-label'];

const annotate = (svg: Element): void => {
  for (const part of TAGGED)
    for (const el of svg.querySelectorAll(SELECTORS[part])) el.setAttribute('data-diagram-part', part);
};

export const peleEngine: DiagramEngine = {
  name: 'pele',
  parse,
  render: (source, { idPrefix }) => renderDiagram(source, { idPrefix, links: false, images: false }),
  annotate,
  partsOf: (root, part) => Array.from(root.querySelectorAll(SELECTORS[part])),
  marksCss,
};
