// What changed inside a block that the rendered diff pairs as an edit: the words of a text, the cells of a table.

/** A half-open range of UTF-16 offsets into a text. */
export type Range = readonly [start: number, end: number];

export type TextMarks = {
  readonly before: readonly Range[];
  readonly after: readonly Range[];
};

/** Past this many characters on either side the words are not compared: the block is marked whole. */
export const MAX_HIGHLIGHT_LENGTH = 2000;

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

/** The changed words of each side; `undefined` when either text is too long to compare. */
export const changedWords = (before: string, after: string): TextMarks | undefined => {
  if (before.length > MAX_HIGHLIGHT_LENGTH || after.length > MAX_HIGHLIGHT_LENGTH) return undefined;
  const a = tokens(before);
  const b = tokens(after);
  const pairs = commonPairs(
    a.map((t) => t.text),
    b.map((t) => t.text),
  );
  return {
    before: rangesOf(
      a,
      unmatched(
        a.length,
        pairs.map((p) => p[0]),
      ),
      before,
    ),
    after: rangesOf(
      b,
      unmatched(
        b.length,
        pairs.map((p) => p[1]),
      ),
      after,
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

// Two rows of a gap that stand for one another: the cells that differ, or are missing on one side.
const editedRow = (grid: readonly [Grid, Grid], rows: readonly [number, number]): CellMarks => {
  const [b, a] = [grid[0][rows[0]] ?? [], grid[1][rows[1]] ?? []];
  const cols = Math.max(b.length, a.length);
  const differing = Array.from({ length: cols }, (_, col) => col).filter((col) => b[col] !== a[col]);
  return {
    before: differing.filter((col) => col < b.length).map((col) => ({ row: rows[0], col })),
    after: differing.filter((col) => col < a.length).map((col) => ({ row: rows[1], col })),
  };
};

type Gap = {
  readonly removed: readonly number[];
  readonly added: readonly number[];
};

// The rows between the rows that both sides share: the ones only the before side has, and the ones only the after side has.
const rowGaps = (before: Grid, after: Grid): readonly Gap[] => {
  const key = (row: readonly string[]): string => row.join('\u0001');
  const same = commonPairs(before.map(key), after.map(key));
  const ends: readonly Pair[] = [...same, [before.length, after.length]];
  return ends.map((end, i): Gap => {
    const from = same[i - 1] ?? [-1, -1];
    return {
      removed: Array.from({ length: end[0] - from[0] - 1 }, (_, n) => from[0] + 1 + n),
      added: Array.from({ length: end[1] - from[1] - 1 }, (_, n) => from[1] + 1 + n),
    };
  });
};

const tooLarge = (before: Grid, after: Grid): boolean =>
  before.length > MAX_HIGHLIGHT_ROWS || after.length > MAX_HIGHLIGHT_ROWS;

/** The changed cells of each side of a table, from the text of its cells; `undefined` when it is too large. */
export const changedCells = (before: Grid, after: Grid): CellMarks | undefined => {
  if (tooLarge(before, after)) return undefined;
  const gaps = rowGaps(before, after).map(({ removed, added }): CellMarks => {
    const paired = Array.from({ length: Math.min(removed.length, added.length) }, (_, n): CellMarks => {
      return editedRow([before, after], [removed[n] ?? 0, added[n] ?? 0]);
    });
    return {
      before: [...paired.flatMap((p) => p.before), ...removed.slice(added.length).flatMap((r) => wholeRow(before, r))],
      after: [...paired.flatMap((p) => p.after), ...added.slice(removed.length).flatMap((r) => wholeRow(after, r))],
    };
  });
  return { before: gaps.flatMap((g) => g.before), after: gaps.flatMap((g) => g.after) };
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
  const candidates = rowGaps(before, after).flatMap(({ removed, added }) =>
    Array.from(
      { length: Math.min(removed.length, added.length) },
      (_, n) => [removed[n] ?? 0, added[n] ?? 0] as const,
    ).flatMap(([rb, ra]) => {
      const [b, a] = [before[rb] ?? [], after[ra] ?? []];
      return Array.from({ length: Math.min(b.length, a.length) }, (_, col) => col)
        .filter((col) => b[col] !== a[col])
        .map((col) => ({
          pair: { before: { row: rb, col }, after: { row: ra, col } } satisfies CellPair,
          length: Math.max(b[col]?.length ?? 0, a[col]?.length ?? 0),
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
