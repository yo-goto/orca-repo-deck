// Pairs and folds the blocks of the two versions of a document, for the rendered diff.

import type { Row } from './diff';
import { changedStrings } from './words';

export const isMarkdownPath = (file: string): boolean => /\.(md|markdown)$/i.test(file);

type Sides = {
  readonly before: string | undefined;
  readonly after: string | undefined;
};

const text = (lines: readonly string[]): string | undefined => (lines.length === 0 ? undefined : lines.join('\n'));

/** The two versions of the file, from a diff with full context; `undefined` for a side without lines. */
export const diffSides = (rows: readonly Row[]): Sides => ({
  before: text(rows.flatMap((r) => (r.oldNo === undefined ? [] : [r.oldText]))),
  after: text(rows.flatMap((r) => (r.newNo === undefined ? [] : [r.newText]))),
});

/** How many lines the YAML frontmatter at the top takes, its two fences included; 0 without one. */
export const frontmatterLength = (lines: readonly string[]): number => {
  if (lines[0]?.trimEnd() !== '---') return 0;
  const close = lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---');
  return close + 1;
};

export type Block = {
  /** 1-based line of the block's first line in its version. */
  readonly line: number;
  readonly kind: string;
  readonly source: string;
  /** What the block shows, apart from how it is written: two blocks with the same key are unchanged. Defaults to `source`. */
  readonly key?: string;
  /** Identifies the content of the images the block shows: a replaced file changes the block. */
  readonly images?: string;
};

// oxfmt-ignore
export type BlockRow<B extends Block> =
  | { readonly type: 'same'; readonly before: B; readonly after: B }
  | { readonly type: 'changed'; readonly before: B; readonly after: B }
  | { readonly type: 'removed'; readonly before: B }
  | { readonly type: 'added'; readonly after: B };

export type Segment<B extends Block> = {
  readonly folded: boolean;
  readonly rows: readonly BlockRow<B>[];
};

const keyOf = (block: Block): string => block.key ?? block.source;

const reads = (a: Block, b: Block): boolean => keyOf(a) === keyOf(b) && a.images === b.images;

type Versions<B extends Block> = {
  readonly before: readonly B[];
  readonly after: readonly B[];
};

const added = <B extends Block>(blocks: readonly B[]): readonly BlockRow<B>[] =>
  blocks.map((after) => ({ type: 'added', after }));

type Grams = {
  readonly counts: ReadonlyMap<string, number>;
  readonly total: number;
};

// Character bigrams need no word boundaries, which Japanese lacks; a lone character counts as one gram.
const gramsOf = (block: Block): Grams => {
  const chars = Array.from(block.source.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim());
  const grams = chars.length < 2 ? chars : chars.slice(1).map((c, i) => chars[i] + c);
  const counts = grams.reduce(
    // eslint-disable-next-line functional/immutable-data -- counts into a map made right here
    (m, g) => m.set(g, (m.get(g) ?? 0) + 1),
    new Map<string, number>(),
  );
  return { counts, total: grams.length };
};

// Sørensen–Dice coefficient of the two bags of grams.
const dice = (a: Grams, b: Grams): number => {
  if (a.total + b.total === 0) return 1;
  const shared = [...a.counts].reduce((n, [g, c]) => n + Math.min(c, b.counts.get(g) ?? 0), 0);
  return (2 * shared) / (a.total + b.total);
};

/** Below this, two blocks of the same kind are different blocks, not an edit of one. */
const MIN_SIMILARITY = 0.4;

/** Past this many candidate pairs in a gap, pairing falls back to the cheap in-order match by kind. */
const MAX_CANDIDATES = 40_000;

const similarity = (b: Block, a: Block, grams: readonly [Grams, Grams]): number => {
  if (a.kind !== b.kind) return 0;
  if (reads(a, b)) return 1;
  const score = dice(grams[0], grams[1]);
  return score >= MIN_SIMILARITY ? score : 0;
};

type Match = {
  readonly b: number;
  readonly a: number;
};

// The pairs, in order on both sides, that add up to the highest similarity.
const bestMatches = <B extends Block>({ before, after }: Versions<B>): readonly Match[] => {
  const gb = before.map(gramsOf);
  const ga = after.map(gramsOf);
  const weight = before.map((b, i) =>
    after.map((a, j) => {
      const [x, y] = [gb[i], ga[j]];
      return x && y ? similarity(b, a, [x, y]) : 0;
    }),
  );
  const best = before.reduce<readonly (readonly number[])[]>(
    (table, _, i) => {
      const above = table[i] ?? [];
      const row = after.reduce<readonly number[]>(
        (acc, _a, j) => {
          const w = weight[i]?.[j] ?? 0;
          const diagonal = w > 0 ? (above[j] ?? 0) + w : 0;
          return [...acc, Math.max(above[j + 1] ?? 0, acc[j] ?? 0, diagonal)];
        },
        [0],
      );
      return [...table, row];
    },
    [after.map(() => 0).concat(0)],
  );
  const at = (i: number, j: number): number => best[i]?.[j] ?? 0;
  // eslint-disable-next-line functional/no-let -- built back to front while walking the table
  let found: readonly Match[] = [];
  // eslint-disable-next-line functional/no-let -- walks the table back from its far corner
  let i = before.length;
  // eslint-disable-next-line functional/no-let -- walks the table back from its far corner
  let j = after.length;
  // eslint-disable-next-line functional/no-loop-statements -- a gap may be too long to recurse through
  while (i > 0 && j > 0) {
    const w = weight[i - 1]?.[j - 1] ?? 0;
    // On a tie the earlier block of `after` is kept for the pair, as the in-order match by kind would.
    if (at(i, j) === at(i, j - 1)) j -= 1;
    else if (at(i, j) === at(i - 1, j)) i -= 1;
    else if (w > 0) {
      found = [{ b: i - 1, a: j - 1 }, ...found];
      i -= 1;
      j -= 1;
    }
  }
  return found;
};

// Without a measure of likeness: each block takes the next one of its kind.
const matchByKind = <B extends Block>({ before, after }: Versions<B>): readonly Match[] =>
  before.reduce<{ readonly used: number; readonly found: readonly Match[] }>(
    ({ used, found }, b, i) => {
      const at = after.findIndex((a, j) => j >= used && a.kind === b.kind);
      return at < 0 ? { used, found } : { used: at + 1, found: [...found, { b: i, a: at }] };
    },
    { used: 0, found: [] },
  ).found;

/**
 * The blocks between two unchanged ones: a block is paired with the block of the same kind it most
 * resembles, in order; a block that resembles none is removed or added.
 */
export const pairGap = <B extends Block>(gap: Versions<B>): readonly BlockRow<B>[] => {
  const { before, after } = gap;
  const matches = before.length * after.length > MAX_CANDIDATES ? matchByKind(gap) : bestMatches(gap);
  const ends = [...matches, { b: before.length, a: after.length }];
  return ends.flatMap((end, i) => {
    const prev = matches[i - 1];
    const from = { b: prev ? prev.b + 1 : 0, a: prev ? prev.a + 1 : 0 };
    const b = before[end.b];
    const a = after[end.a];
    const between: readonly BlockRow<B>[] = [
      ...before.slice(from.b, end.b).map((x): BlockRow<B> => ({ type: 'removed', before: x })),
      ...added(after.slice(from.a, end.a)),
    ];
    return b && a ? [...between, { type: reads(a, b) ? 'same' : 'changed', before: b, after: a } as const] : between;
  });
};

type Anchor = {
  readonly b: number;
  readonly a: number;
};

// Pairs what lies between the anchors by likeness.
const pairBetween = <B extends Block>(
  { before, after }: Versions<B>,
  anchors: readonly Anchor[],
): readonly BlockRow<B>[] => {
  const ends = [...anchors, { b: before.length, a: after.length }];
  return ends.flatMap((end, i) => {
    const prev = anchors[i - 1];
    const gap = pairGap({
      before: before.slice(prev ? prev.b + 1 : 0, end.b),
      after: after.slice(prev ? prev.a + 1 : 0, end.a),
    });
    const b = before[end.b];
    const a = after[end.a];
    return b && a ? [...gap, { type: 'same' as const, before: b, after: a }] : gap;
  });
};

/**
 * Pairs blocks that no text diff anchors, such as the items of a list: the ones that read the same, in order, are unchanged.
 * `undefined` when there are too many to compare.
 */
export const pairByKey = <B extends Block>(versions: Versions<B>): readonly BlockRow<B>[] | undefined => {
  const keys = (blocks: readonly B[]): readonly string[] =>
    blocks.map((block) => JSON.stringify([keyOf(block), block.images]));
  const marks = changedStrings(keys(versions.before), keys(versions.after));
  if (!marks) return undefined;
  const unchanged = (count: number, changed: readonly number[]): readonly number[] => {
    const marked = new Set(changed);
    return Array.from({ length: count }, (_, i) => i).filter((i) => !marked.has(i));
  };
  const after = unchanged(versions.after.length, marks.after);
  const anchors = unchanged(versions.before.length, marks.before).flatMap((b, i): readonly Anchor[] => {
    const a = after[i];
    return a === undefined ? [] : [{ b, a }];
  });
  return pairBetween(versions, anchors);
};

/**
 * `lines` are the rows of the text diff with full context: a block is unchanged when git kept its first
 * line and the block starting there on the other side reads the same.
 */
export const pairBlocks = <B extends Block>(
  { before, after }: Versions<B>,
  lines: readonly Row[],
): readonly BlockRow<B>[] => {
  const kept = new Map(lines.flatMap((r) => (r.kind === 'ctx' ? [[r.oldNo, r.newNo] as const] : [])));
  const starts = new Map(after.map((a, i) => [a.line, i] as const));
  const anchors = before.flatMap((block, b): readonly Anchor[] => {
    const newNo = kept.get(block.line);
    const a = newNo === undefined ? undefined : starts.get(newNo);
    const other = a === undefined ? undefined : after[a];
    return a !== undefined && other?.kind === block.kind && reads(other, block) ? [{ b, a }] : [];
  });
  return pairBetween({ before, after }, anchors);
};

// A heading that was added is a change itself, so only the headings of the old version need looking up.
const isOldHeading = <B extends Block>(row: BlockRow<B>): boolean =>
  row.type !== 'added' && row.before.kind === 'heading';

/** Keeps the changed blocks, one block around each, and the headings above them; folds the rest. */
export const foldRows = <B extends Block>(rows: readonly BlockRow<B>[]): readonly Segment<B>[] => {
  const changed = rows.flatMap((r, i) => (r.type === 'same' ? [] : [i]));
  const shown = new Set(
    changed.flatMap((i) => [i - 1, i, i + 1, rows.slice(0, i).map(isOldHeading).lastIndexOf(true)]),
  );
  const starts = rows.flatMap((_, i) => (i === 0 || shown.has(i) !== shown.has(i - 1) ? [i] : []));
  return starts.map((start, j) => ({ folded: !shown.has(start), rows: rows.slice(start, starts[j + 1]) }));
};
