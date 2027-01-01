import type { ErModel, FlowModel, SequenceFrame, SequenceModel } from '../core/diff/diagram';

// A diagram of a kind that can be compared, read out of its source.
// oxfmt-ignore
export type ParsedDiagram =
  | { readonly kind: 'flowchart'; readonly model: FlowModel }
  | { readonly kind: 'sequence'; readonly model: SequenceModel; readonly frames: readonly SequenceFrame[] }
  | { readonly kind: 'er'; readonly model: ErModel };

// The parts of a drawing that a mark can land on. An engine finds them in its own drawing.
// oxfmt-ignore
export type DiagramPart =
  | 'node'
  | 'entity'
  | 'lifeline'
  | 'edge'
  | 'edge-label'
  | 'note'
  | 'frame'
  | 'frame-kind'
  | 'frame-label'
  | 'er-attribute-text';

export type RenderOptions = { readonly idPrefix: string };

export type DiagramEngine = {
  readonly name: 'pele';
  readonly parse: (source: string) => ParsedDiagram | undefined;
  readonly render: (source: string, options: RenderOptions) => { readonly svg: string };
  // Gives the parts of a drawing the common attribute the rules of the marks select them by.
  readonly annotate: (svg: Element) => void;
  readonly partsOf: (root: Element, part: DiagramPart) => readonly Element[];
  // The rules that draw the marks on the parts of its drawings.
  readonly marksCss: (cls: string, colour: string, mark: string) => string;
};
