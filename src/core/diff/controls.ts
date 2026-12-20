// Which controls the diff view offers, and what the Split / Unified choice arranges.
import { diffSides } from './blocks';
import { parseUnified, type DiffMode, type DiffPayload } from './diff';
import { isPictureDiff, renderedKind } from './rendered';

export type DiffFile = 'text' | 'markdown' | 'picture-with-lines' | 'picture-only' | 'no-lines';
/** Whether the diff has lines of both versions of the file. */
export type DiffSides = 'both' | 'one';
export type DocView = 'text' | 'rendered';

export type DiffShape = {
  readonly file: DiffFile;
  readonly sides: DiffSides;
  /** The diff lacks a part of the file: cut at the limit, or only the lines around the changes. */
  readonly incomplete: boolean;
};

export type DiffState = DiffShape & {
  /** The chosen view; a diff that cannot show it shows its own. */
  readonly view: DocView;
  readonly mode: DiffMode;
};

export type DiffControls = {
  readonly body: 'message' | 'table' | 'document' | 'pictures';
  /** The Text / Rendered buttons. */
  readonly views: 'none' | 'open' | 'rendered-disabled';
  /** How the body is arranged; `fixed`: the choice changes nothing, so no Split / Unified buttons. */
  readonly layout: DiffMode | 'fixed';
};

const fileOf = (p: DiffPayload): DiffFile => {
  switch (renderedKind(p)) {
    case 'only':
      return 'picture-only';
    case 'switchable':
      return isPictureDiff(p) ? 'picture-with-lines' : 'markdown';
    case 'none': {
      const { rows, binary } = parseUnified(p.diff);
      return binary || rows.length === 0 ? 'no-lines' : 'text';
    }
  }
};

export const diffShape = (p: DiffPayload): DiffShape => {
  const { before, after } = diffSides(parseUnified(p.diff).rows);
  return {
    file: fileOf(p),
    sides: before !== undefined && after !== undefined ? 'both' : 'one',
    incomplete: p.truncated === true || p.excerpt === true,
  };
};

// A document on one side only looks the same in both layouts. Pictures keep a frame for each side.
const DOCUMENT_HAS_LAYOUT: Readonly<Record<DiffSides, boolean>> = { both: true, one: false };

const markdownControls = ({ view, sides, mode, incomplete }: DiffState): DiffControls => {
  // The document cannot be built from a part of the file.
  if (incomplete) return { body: 'table', views: 'rendered-disabled', layout: mode };
  switch (view) {
    case 'text':
      return { body: 'table', views: 'open', layout: mode };
    case 'rendered':
      return { body: 'document', views: 'open', layout: DOCUMENT_HAS_LAYOUT[sides] ? mode : 'fixed' };
  }
};

// An incomplete text diff does not cut the pictures.
const pictureControls = ({ view, mode }: DiffState): DiffControls => {
  switch (view) {
    case 'text':
      return { body: 'table', views: 'open', layout: mode };
    case 'rendered':
      return { body: 'pictures', views: 'open', layout: mode };
  }
};

export const diffControls = (state: DiffState): DiffControls => {
  switch (state.file) {
    case 'text':
      return { body: 'table', views: 'none', layout: state.mode };
    case 'markdown':
      return markdownControls(state);
    case 'picture-with-lines':
      return pictureControls(state);
    case 'picture-only':
      return { body: 'pictures', views: 'none', layout: state.mode };
    case 'no-lines':
      return { body: 'message', views: 'none', layout: 'fixed' };
  }
};
