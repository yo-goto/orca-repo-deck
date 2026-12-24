import type { DiffSide, ThreadPlace } from '../protocol/protocol';

type PierreSide = 'deletions' | 'additions';

/** The lines the reader selected in the diff, as Pierre reports them: `start` may be below `end`. */
export type SelectedLines = {
  readonly start: number;
  readonly end: number;
  readonly side?: PierreSide;
  /** Set when the selection ends on the other side from where it started. */
  readonly endSide?: PierreSide;
};

export type CommentTarget = Extract<ThreadPlace, { readonly type: 'lines' }>;

const SIDES: Readonly<Record<PierreSide, DiffSide>> = { deletions: 'old', additions: 'new' };

const isLine = (v: number): boolean => Number.isSafeInteger(v) && v > 0;

/** Where a comment on the selected lines goes. Lines of both sides are not one target on GitHub, so they have none. */
export const commentTarget = ({ start, end, side, endSide }: SelectedLines): CommentTarget | undefined => {
  if (side === undefined || (endSide !== undefined && endSide !== side)) return undefined;
  if (!isLine(start) || !isLine(end)) return undefined;
  const first = Math.min(start, end);
  const last = Math.max(start, end);
  return { type: 'lines', side: SIDES[side], line: last, ...(first < last ? { startLine: first } : {}) };
};

export const sameTarget = (a: CommentTarget | undefined, b: CommentTarget | undefined): boolean =>
  a === undefined || b === undefined ? a === b : a.side === b.side && a.line === b.line && a.startLine === b.startLine;

export type DraftInput = {
  /** Where the box is now. */
  readonly shown: CommentTarget | undefined;
  /** Where the reader has selected now: nothing when the selection is cleared or is not one target. */
  readonly selected: CommentTarget | undefined;
  /** The box holds text the reader wrote. */
  readonly typed: boolean;
};

/** A box with text is never taken away by a click elsewhere: only a new selection moves it. */
export const draftTarget = ({ shown, selected, typed }: DraftInput): CommentTarget | undefined =>
  selected ?? (typed ? shown : undefined);
