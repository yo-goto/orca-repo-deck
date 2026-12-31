// Which units of a long table or list the rendered diff folds, and how a fold opens a few units at a time.

/** Units kept on each side of a changed one. */
export const FOLD_CONTEXT = 2;

/** A block with fewer units than this is never folded. */
export const MIN_FOLD_UNITS = 12;

/** A run of unchanged units shorter than this is shown instead of folded. */
export const MIN_FOLD_RUN = 3;

/** How many units one press of a fold's button opens. */
export const FOLD_STEP = 5;

/** Past this many characters on either side, the Unified layout does not merge an edited table or list: it keeps the two drawings. */
export const MAX_MERGE_LENGTH = 100_000;

/** The units `start` up to, not including, `end`. */
export type Run = {
  readonly folded: boolean;
  readonly start: number;
  readonly end: number;
};

type FoldInput = {
  readonly count: number;
  /** Indexes of the units that changed. */
  readonly changed: readonly number[];
};

const span = (from: number, to: number): readonly number[] => Array.from({ length: to - from }, (_, i) => from + i);

const merged = (runs: readonly Run[]): readonly Run[] =>
  runs.reduce<readonly Run[]>((acc, run) => {
    const last = acc.at(-1);
    return last && last.folded === run.folded ? [...acc.slice(0, -1), { ...last, end: run.end }] : [...acc, run];
  }, []);

/** Keeps the changed units and `FOLD_CONTEXT` on each side, and folds the rest; short blocks and short runs stay shown. */
export const foldRuns = ({ count, changed }: FoldInput): readonly Run[] => {
  if (count === 0) return [];
  if (count < MIN_FOLD_UNITS || changed.length === 0) return [{ folded: false, start: 0, end: count }];
  const kept = new Set(changed.flatMap((i) => span(i - FOLD_CONTEXT, i + FOLD_CONTEXT + 1)));
  const starts = span(0, count).filter((i) => i === 0 || kept.has(i) !== kept.has(i - 1));
  const runs = starts.map((start, j) => ({ folded: !kept.has(start), start, end: starts[j + 1] ?? count }));
  return merged(
    runs.map((run) => (run.folded && run.end - run.start < MIN_FOLD_RUN ? { ...run, folded: false } : run)),
  );
};

type Reveal = {
  /** `all` opens the whole run; the others open `step` units from that edge of it. */
  readonly edge: 'start' | 'end' | 'all';
  readonly step: number;
};

/** The runs a folded run becomes when it is opened: what stays folded is never shorter than `MIN_FOLD_RUN`. */
export const revealRun = (run: Run, { edge, step }: Reveal): readonly Run[] => {
  const length = run.end - run.start;
  const all: readonly Run[] = [{ folded: false, start: run.start, end: run.end }];
  if (edge === 'all' || length - step < MIN_FOLD_RUN) return all;
  if (edge === 'start') {
    return [
      { folded: false, start: run.start, end: run.start + step },
      { folded: true, start: run.start + step, end: run.end },
    ];
  }
  return [
    { folded: true, start: run.start, end: run.end - step },
    { folded: false, start: run.end - step, end: run.end },
  ];
};

type SideUnits = {
  readonly count: number;
  /** Indexes of the changed units, ascending. */
  readonly changed: readonly number[];
};

type Sides = {
  readonly before: SideUnits;
  readonly after: SideUnits;
};

/** What one place of the block holds: a unit of each side, or of one side only, and whether it changed. */
export type Unit = {
  readonly before: number | undefined;
  readonly after: number | undefined;
  readonly changed: boolean;
};

const unchangedOf = ({ count, changed }: SideUnits): readonly number[] => {
  const marked = new Set(changed);
  return span(0, count).filter((i) => !marked.has(i));
};

// The changed units of one side that sit between two unchanged ones (`from` up to, not including, `to`).
const between = (side: SideUnits, from: number, to: number): readonly number[] =>
  side.changed.filter((i) => i >= from && i < to);

/**
 * Puts the two sides of an edited block on one list: the unchanged units stand for one another in order, and the changed ones
 * between the same two of them stand for one another in order, the rest on their own.
 * `undefined` when the sides have different numbers of unchanged units, which no list of places can show.
 */
export const alignUnits = ({ before, after }: Sides): readonly Unit[] | undefined => {
  const [anchorsB, anchorsA] = [unchangedOf(before), unchangedOf(after)];
  if (anchorsB.length !== anchorsA.length) return undefined;
  const ends = anchorsB.length;
  return span(0, ends + 1).flatMap((k) => {
    const [fromB, toB] = [k === 0 ? 0 : (anchorsB[k - 1] ?? 0) + 1, anchorsB[k] ?? before.count];
    const [fromA, toA] = [k === 0 ? 0 : (anchorsA[k - 1] ?? 0) + 1, anchorsA[k] ?? after.count];
    const [changedB, changedA] = [between(before, fromB, toB), between(after, fromA, toA)];
    const edited = span(0, Math.max(changedB.length, changedA.length)).map((i): Unit => ({
      before: changedB[i],
      after: changedA[i],
      changed: true,
    }));
    const anchor: readonly Unit[] = k < ends ? [{ before: anchorsB[k], after: anchorsA[k], changed: false }] : [];
    return [...edited, ...anchor];
  });
};

/** A run of the list the user sees; `origin` is the fold it comes from, so that what a fold opened can be folded again. */
export type Piece = Run & {
  readonly origin: number | undefined;
};

/** The first state of a block: each fold is a piece of its own. */
export const piecesOf = (runs: readonly Run[]): readonly Piece[] =>
  runs.reduce<{ readonly next: number; readonly pieces: readonly Piece[] }>(
    ({ next, pieces }, run) =>
      run.folded
        ? { next: next + 1, pieces: [...pieces, { ...run, origin: next }] }
        : { next, pieces: [...pieces, { ...run, origin: undefined }] },
    { next: 0, pieces: [] },
  ).pieces;

// What two presses opened next to each other is one shown run.
const joined = (pieces: readonly Piece[]): readonly Piece[] =>
  pieces.reduce<readonly Piece[]>((acc, piece) => {
    const last = acc.at(-1);
    return last && !last.folded && !piece.folded && last.origin === piece.origin
      ? [...acc.slice(0, -1), { ...last, end: piece.end }]
      : [...acc, piece];
  }, []);

/** Opens a step of the folded piece at `index`; what it opens keeps the piece's origin. */
export const openPiece = (pieces: readonly Piece[], index: number, reveal: Reveal): readonly Piece[] => {
  const piece = pieces[index];
  if (piece === undefined || !piece.folded) return pieces;
  const opened = revealRun(piece, reveal).map((run): Piece => ({ ...run, origin: piece.origin }));
  return joined([...pieces.slice(0, index), ...opened, ...pieces.slice(index + 1)]);
};

/** Opens every fold, and keeps their origins. */
export const openAll = (pieces: readonly Piece[]): readonly Piece[] =>
  joined(pieces.map((piece) => ({ ...piece, folded: false })));

/** Puts everything that came from the same fold as the piece at `index` back into that fold. */
export const refoldPiece = (pieces: readonly Piece[], index: number): readonly Piece[] => {
  const origin = pieces[index]?.origin;
  if (origin === undefined) return pieces;
  const [first, last] = [
    pieces.findIndex((p) => p.origin === origin),
    pieces.findLastIndex((p) => p.origin === origin),
  ];
  const [head, tail] = [pieces[first], pieces[last]];
  if (!head || !tail) return pieces;
  return [
    ...pieces.slice(0, first),
    { folded: true, start: head.start, end: tail.end, origin },
    ...pieces.slice(last + 1),
  ];
};

/** Whether a press of a step button opens only part of the piece; otherwise only "all" is worth offering. */
export const canStep = (piece: Piece): boolean => piece.end - piece.start - FOLD_STEP >= MIN_FOLD_RUN;
