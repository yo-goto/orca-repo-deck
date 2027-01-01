// What changed inside a block that the rendered diff pairs as an edit: the words of a text, the cells of a table.

/** A half-open range of UTF-16 offsets into a text. */
export type Range = readonly [start: number, end: number];

export type TextMarks = {
  readonly before: readonly Range[];
  readonly after: readonly Range[];
};

/** Past this many characters on either side the words are not compared: the block is marked whole. */
export const MAX_HIGHLIGHT_LENGTH = 2000;

/** Common words between two changes are marked with them up to this many characters, when neither change is shorter. */
export const MAX_JOINED_GAP = 20;

/** A changed table cell shorter than this is marked whole; a longer one also gets its changed words marked. */
export const MIN_CELL_WORDS_LENGTH = 40;

/** The words of a table are compared in cells, in reading order, until their lengths add up to this; the cells after are marked whole. */
export const MAX_TABLE_WORDS_LENGTH = 20000;

/** Past this many rows on either side the cells are not compared. */
export const MAX_HIGHLIGHT_ROWS = 400;

type Pair = readonly [before: number, after: number];

/* eslint-disable functional/no-let, functional/no-loop-statements, functional/immutable-data --
   a table of up to MAX_HIGHLIGHT_LENGTH squared cells is filled in place and walked back; copying it per cell is too slow */

// The longest common subsequence of two lists, as the index pairs it joins, in order.
const commonPairs = (before: readonly string[], after: readonly string[]): readonly Pair[] => {
  const head = (() => {
    let n = 0;
    while (n < before.length && n < after.length && before[n] === after[n]) n += 1;
    return n;
  })();
  const tail = (() => {
    let n = 0;
    while (
      n < before.length - head &&
      n < after.length - head &&
      before[before.length - 1 - n] === after[after.length - 1 - n]
    )
      n += 1;
    return n;
  })();
  const a = before.slice(head, before.length - tail);
  const b = after.slice(head, after.length - tail);
  const width = b.length + 1;
  const table = new Int32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * width + j] =
        a[i] === b[j]
          ? (table[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(table[(i + 1) * width + j] ?? 0, table[i * width + j + 1] ?? 0);
    }
  }
  let middle: readonly Pair[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      middle = [...middle, [head + i, head + j]];
      i += 1;
      j += 1;
    } else if ((table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0)) i += 1;
    else j += 1;
  }
  const heads = Array.from({ length: head }, (_, n): Pair => [n, n]);
  const tails = Array.from({ length: tail }, (_, n): Pair => [before.length - tail + n, after.length - tail + n]);
  return [...heads, ...middle, ...tails];
};

/* eslint-enable functional/no-let, functional/no-loop-statements, functional/immutable-data */

type Token = {
  readonly text: string;
  readonly start: number;
};

// Japanese has no spaces between words, hence a segmenter instead of a split.
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });

const tokens = (text: string): readonly Token[] =>
  Array.from(segmenter.segment(text), ({ segment, index }) => ({ text: segment, start: index }));

const unmatched = (count: number, matched: readonly number[]): readonly number[] =>
  Array.from({ length: count }, (_, i) => i).filter((i) => !matched.includes(i));

// Neighbouring tokens become one range. A range of blanks only is not worth a mark, and blanks at its ends are left out.
const rangesOf = (all: readonly Token[], changed: readonly number[], source: string): readonly Range[] =>
  changed
    .reduce<readonly (readonly number[])[]>((runs, i) => {
      const last = runs[runs.length - 1];
      return last && last[last.length - 1] === i - 1 ? [...runs.slice(0, -1), [...last, i]] : [...runs, [i]];
    }, [])
    .flatMap((run): readonly Range[] => {
      const first = all[run[0] ?? 0];
      const last = all[run[run.length - 1] ?? 0];
      if (!first || !last) return [];
      const raw = source.slice(first.start, last.start + last.text.length);
      const word = raw.trim();
      if (word === '') return [];
      const start = first.start + raw.indexOf(word);
      return [[start, start + word.length]];
    });

type Side = {
  readonly source: string;
  readonly tokens: readonly Token[];
};

const sideOf = (source: string): Side => ({ source, tokens: tokens(source) });

// The characters of the tokens from one index up to another, without the blanks around them.
const lengthBetween = ({ source, tokens: all }: Side, from: number, to: number): number =>
  source.slice(all[from]?.start ?? source.length, all[to]?.start ?? source.length).trim().length;

type Run = readonly Pair[];

// Pairs that follow one another on both sides.
const runsOf = (pairs: readonly Pair[]): readonly Run[] => {
  const starts = pairs.flatMap(([b, a], i) => {
    const last = pairs[i - 1];
    return last && last[0] === b - 1 && last[1] === a - 1 ? [] : [i];
  });
  return starts.map((start, i) => pairs.slice(start, starts[i + 1]));
};

// In a rewritten sentence the words both sides happen to share (`a`, `the`, `の`) would cut the mark into pieces.
// Leaving one out makes the change around it longer, which can leave out the next one, hence the repetition.
const withoutShortRuns = (runs: readonly Run[], before: Side, after: Side): readonly Run[] => {
  const changes = Array.from({ length: runs.length + 1 }, (_, i) => {
    const [b, a] = runs[i - 1]?.at(-1) ?? [-1, -1];
    const [nextB, nextA] = runs[i]?.[0] ?? [before.tokens.length, after.tokens.length];
    return Math.max(lengthBetween(before, b + 1, nextB), lengthBetween(after, a + 1, nextA));
  });
  const kept = runs.filter((run, i) => {
    const length = lengthBetween(before, run[0]?.[0] ?? 0, (run.at(-1)?.[0] ?? 0) + 1);
    return length > Math.min(MAX_JOINED_GAP, changes[i] ?? 0, changes[i + 1] ?? 0);
  });
  return kept.length === runs.length ? runs : withoutShortRuns(kept, before, after);
};

/** The changed words of each side; `undefined` when either text is too long to compare. */
export const changedWords = (before: string, after: string): TextMarks | undefined => {
  if (before.length > MAX_HIGHLIGHT_LENGTH || after.length > MAX_HIGHLIGHT_LENGTH) return undefined;
  const [b, a] = [sideOf(before), sideOf(after)];
  const pairs = commonPairs(
    b.tokens.map((t) => t.text),
    a.tokens.map((t) => t.text),
  );
  const kept = withoutShortRuns(runsOf(pairs), b, a).flat();
  const marksOf = ({ source, tokens: all }: Side, matched: readonly number[]): readonly Range[] =>
    rangesOf(all, unmatched(all.length, matched), source);
  return {
    before: marksOf(
      b,
      kept.map((p) => p[0]),
    ),
    after: marksOf(
      a,
      kept.map((p) => p[1]),
    ),
  };
};

export type StringMarks = {
  readonly before: readonly number[];
  readonly after: readonly number[];
};

// Where a change could stand in more than one place (`a + [x +] b` or `a [+ x] + b`), it is put on the left: the
// lists are compared from their ends, so that a sign stays with the term it belongs to.
const reversed = (list: readonly string[]): readonly string[] => [...list].reverse();

/** The indexes of the strings that differ on each side; `undefined` when either list is too long to compare. */
export const changedStrings = (before: readonly string[], after: readonly string[]): StringMarks | undefined => {
  if (before.length > MAX_HIGHLIGHT_LENGTH || after.length > MAX_HIGHLIGHT_LENGTH) return undefined;
  const pairs = commonPairs(reversed(before), reversed(after));
  const flip = (indexes: readonly number[], length: number): readonly number[] =>
    indexes.map((i) => length - 1 - i).sort((x, y) => x - y);
  const marks = {
    before: unmatched(
      before.length,
      pairs.map((p) => p[0]),
    ),
    after: unmatched(
      after.length,
      pairs.map((p) => p[1]),
    ),
  };
  return { before: flip(marks.before, before.length), after: flip(marks.after, after.length) };
};

export type Cell = {
  readonly row: number;
  readonly col: number;
};

export type CellMarks = {
  readonly before: readonly Cell[];
  readonly after: readonly Cell[];
};

type Grid = readonly (readonly string[])[];

const wholeRow = (grid: Grid, row: number): readonly Cell[] =>
  Array.from({ length: grid[row]?.length ?? 0 }, (_, col) => ({ row, col }));

type Gap = {
  readonly removed: readonly number[];
  readonly added: readonly number[];
};

// The indexes between the pairs of a common subsequence: the ones only the before side has, and the ones only the after side has.
const gapsBetween = (lengths: Pair, same: readonly Pair[]): readonly Gap[] => {
  const ends: readonly Pair[] = [...same, lengths];
  return ends.map((end, i): Gap => {
    const from = same[i - 1] ?? [-1, -1];
    return {
      removed: Array.from({ length: end[0] - from[0] - 1 }, (_, n) => from[0] + 1 + n),
      added: Array.from({ length: end[1] - from[1] - 1 }, (_, n) => from[1] + 1 + n),
    };
  });
};

const pairedByPosition = ({ removed, added }: Gap): readonly Pair[] =>
  Array.from({ length: Math.min(removed.length, added.length) }, (_, n): Pair => [removed[n] ?? 0, added[n] ?? 0]);

const widest = (grid: Grid): number => grid.reduce((width, row) => Math.max(width, row.length), 0);

// A heading that no heading of the other side can equal, standing for a column the heading row does not reach.
const headings = (grid: Grid, side: string): readonly string[] =>
  Array.from({ length: widest(grid) }, (_, col) => grid[0]?.[col] ?? `\u0002${side}${col}`);

// The columns that stand for one another: the ones with the same heading, and between them, by position, the ones without.
// The columns left out of the pairs exist on one side only.
const columnPairs = (before: Grid, after: Grid): readonly Pair[] => {
  const [b, a] = [headings(before, 'before'), headings(after, 'after')];
  const same = commonPairs(b, a);
  return [...same, ...gapsBetween([b.length, a.length], same).flatMap(pairedByPosition)].sort((x, y) => x[0] - y[0]);
};

// The columns of a side that are in no pair.
const unpaired = (width: number, pairs: readonly Pair[], side: 0 | 1): readonly number[] =>
  Array.from({ length: width }, (_, col) => col).filter((col) => !pairs.some((pair) => pair[side] === col));

// The rows between the rows that both sides share, comparing only the cells of paired columns:
// the rows only the before side has, and the rows only the after side has.
const rowGaps = (before: Grid, after: Grid, columns: readonly Pair[]): readonly Gap[] => {
  const key = (row: readonly string[], side: 0 | 1): string =>
    columns.map((pair) => row[pair[side]] ?? '\u0003').join('\u0001');
  const same = commonPairs(
    before.map((row) => key(row, 0)),
    after.map((row) => key(row, 1)),
  );
  return gapsBetween([before.length, after.length], same);
};

// Two rows of a gap that stand for one another: the cells of paired columns that differ, or are missing on one side.
const editedRow = (grid: readonly [Grid, Grid], rows: Pair, columns: readonly Pair[]): CellMarks => {
  const [b, a] = [grid[0][rows[0]] ?? [], grid[1][rows[1]] ?? []];
  const differing = columns.filter(([cb, ca]) => b[cb] !== a[ca]);
  return {
    before: differing.filter(([cb]) => cb < b.length).map(([cb]) => ({ row: rows[0], col: cb })),
    after: differing.filter(([, ca]) => ca < a.length).map(([, ca]) => ({ row: rows[1], col: ca })),
  };
};

const columnCells = (grid: Grid, cols: readonly number[]): readonly Cell[] =>
  grid.flatMap((row, r) => cols.filter((col) => col < row.length).map((col) => ({ row: r, col })));

const withoutDuplicates = (cells: readonly Cell[]): readonly Cell[] =>
  cells.filter((cell, i) => cells.findIndex((c) => c.row === cell.row && c.col === cell.col) === i);

const tooLarge = (before: Grid, after: Grid): boolean =>
  before.length > MAX_HIGHLIGHT_ROWS || after.length > MAX_HIGHLIGHT_ROWS;

/** The changed cells of each side of a table, from the text of its cells; `undefined` when it is too large. */
export const changedCells = (before: Grid, after: Grid): CellMarks | undefined => {
  if (tooLarge(before, after)) return undefined;
  const columns = columnPairs(before, after);
  const gaps = rowGaps(before, after, columns).map(({ removed, added }): CellMarks => {
    const paired = pairedByPosition({ removed, added }).map((rows) => editedRow([before, after], rows, columns));
    return {
      before: [...paired.flatMap((p) => p.before), ...removed.slice(added.length).flatMap((r) => wholeRow(before, r))],
      after: [...paired.flatMap((p) => p.after), ...added.slice(removed.length).flatMap((r) => wholeRow(after, r))],
    };
  });
  return {
    before: withoutDuplicates([
      ...gaps.flatMap((g) => g.before),
      ...columnCells(before, unpaired(widest(before), columns, 0)),
    ]),
    after: withoutDuplicates([
      ...gaps.flatMap((g) => g.after),
      ...columnCells(after, unpaired(widest(after), columns, 1)),
    ]),
  };
};

export type CellPair = {
  readonly before: Cell;
  readonly after: Cell;
};

/**
 * The changed cells whose words are worth comparing: they stand on both sides, are long enough, and fit in the budget of the table.
 * Empty when the table is too large.
 */
export const editedCells = (before: Grid, after: Grid): readonly CellPair[] => {
  if (tooLarge(before, after)) return [];
  const columns = columnPairs(before, after);
  const candidates = rowGaps(before, after, columns).flatMap((gap) =>
    pairedByPosition(gap).flatMap(([rb, ra]) => {
      const [b, a] = [before[rb] ?? [], after[ra] ?? []];
      return columns
        .filter(([cb, ca]) => cb < b.length && ca < a.length && b[cb] !== a[ca])
        .map(([cb, ca]) => ({
          pair: { before: { row: rb, col: cb }, after: { row: ra, col: ca } } satisfies CellPair,
          length: Math.max(b[cb]?.length ?? 0, a[ca]?.length ?? 0),
        }));
    }),
  );
  return candidates
    .filter(({ length }) => length >= MIN_CELL_WORDS_LENGTH && length <= MAX_HIGHLIGHT_LENGTH)
    .reduce<{ readonly used: number; readonly pairs: readonly CellPair[] }>(
      (taken, { pair, length }) =>
        taken.used + length > MAX_TABLE_WORDS_LENGTH
          ? taken
          : { used: taken.used + length, pairs: [...taken.pairs, pair] },
      { used: 0, pairs: [] },
    ).pairs;
};

export type Indexes = {
  readonly before: readonly number[];
  readonly after: readonly number[];
};

/** The columns that one side alone has (added, deleted, or moved away), by their index on that side. */
export const unpairedColumns = (before: Grid, after: Grid): Indexes => {
  const pairs = columnPairs(before, after);
  return { before: unpaired(widest(before), pairs, 0), after: unpaired(widest(after), pairs, 1) };
};

/** The rows that one side alone has (added or deleted, not edited), by their index on that side. */
export const unpairedRows = (before: Grid, after: Grid): Indexes => {
  const gaps = rowGaps(before, after, columnPairs(before, after));
  return {
    before: gaps.flatMap(({ removed, added }) => removed.slice(added.length)),
    after: gaps.flatMap(({ removed, added }) => added.slice(removed.length)),
  };
};
