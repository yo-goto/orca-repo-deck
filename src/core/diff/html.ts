// Which elements differ between the two versions of an HTML page, for the rendered diff.
import { pairGap, type Block, type BlockRow } from './blocks';

/** An element, or a run of text (`tag` is `#text`, its content in `own`). */
export type HtmlNode = {
  readonly tag: string;
  /** What the node is apart from its children: its attributes, or its text. */
  readonly own: string;
  readonly children: readonly HtmlNode[];
};

export type Change = 'changed' | 'removed' | 'added';

/** The changed elements of each version, keyed by the nodes given. */
export type HtmlChanges = {
  readonly before: ReadonlyMap<HtmlNode, Change>;
  readonly after: ReadonlyMap<HtmlNode, Change>;
};

/** Longer runs of siblings are not searched for the unchanged ones between the ends, only paired in order. */
const MAX_SEARCHED = 300;

const TEXT = '#text';

/** A node with a key that equal subtrees share. */
type Sibling = Block & {
  readonly node: HtmlNode;
  readonly children: readonly Sibling[];
};

type Siblings = {
  readonly before: readonly Sibling[];
  readonly after: readonly Sibling[];
};

type Mark = {
  readonly side: 'before' | 'after';
  readonly node: HtmlNode;
  readonly change: Change;
};

/** Indexes of an unchanged sibling in `before` and in `after`. */
type Anchor = readonly [number, number];

const keyed = (node: HtmlNode, line: number): Sibling => {
  const children = node.children.map(keyed);
  // Lengths in front keep the key unambiguous without escaping, which would double with every level.
  const source = `${node.tag.length}:${node.tag}${node.own.length}:${node.own}[${children.map((c) => c.source).join('')}]`;
  return { line, kind: node.tag, source, node, children };
};

/** The longest common subsequence of equal subtrees. */
const longest = ({ before, after }: Siblings): readonly Anchor[] => {
  if (before.length > MAX_SEARCHED || after.length > MAX_SEARCHED) return [];
  // `lengths[i][j]`: the length of the subsequence of `before` from `i` and `after` from `j`.
  const empty: readonly number[] = Array.from({ length: after.length + 1 }, () => 0);
  const lengths = before.reduceRight<readonly (readonly number[])[]>(
    (below, b) => {
      const next = below[0] ?? empty;
      const row = after.reduceRight<readonly number[]>(
        (right, a, j) => [
          b.source === a.source ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, right[0] ?? 0),
          ...right,
        ],
        [0],
      );
      return [row, ...below];
    },
    [empty],
  );
  const walk = (i: number, j: number): readonly Anchor[] => {
    if (i >= before.length || j >= after.length) return [];
    if (before[i]?.source === after[j]?.source) return [[i, j], ...walk(i + 1, j + 1)];
    return (lengths[i + 1]?.[j] ?? 0) >= (lengths[i]?.[j + 1] ?? 0) ? walk(i + 1, j) : walk(i, j + 1);
  };
  return walk(0, 0);
};

/** The equal siblings at both ends are matched first, so that a long list only searches its middle. */
const anchors = ({ before, after }: Siblings): readonly Anchor[] => {
  const shorter = Math.min(before.length, after.length);
  const differs = Array.from({ length: shorter }, (_, i) => before[i]?.source !== after[i]?.source).indexOf(true);
  const head = differs === -1 ? shorter : differs;
  const differsBack = Array.from(
    { length: shorter - head },
    (_, i) => before.at(-1 - i)?.source !== after.at(-1 - i)?.source,
  ).indexOf(true);
  const tail = differsBack === -1 ? shorter - head : differsBack;
  const middle = longest({
    before: before.slice(head, before.length - tail),
    after: after.slice(head, after.length - tail),
  });
  return [
    ...Array.from({ length: head }, (_, i): Anchor => [i, i]),
    ...middle.map(([i, j]): Anchor => [i + head, j + head]),
    ...Array.from({ length: tail }, (_, i): Anchor => [before.length - tail + i, after.length - tail + i]),
  ];
};

const element = (b: Sibling, a: Sibling): readonly Mark[] => {
  if (b.source === a.source) return [];
  const own: readonly Mark[] =
    b.node.own === a.node.own
      ? []
      : [
          { side: 'before', node: b.node, change: 'changed' },
          { side: 'after', node: a.node, change: 'changed' },
        ];
  return [...own, ...children(b, a)];
};

const row = (r: BlockRow<Sibling>, b: Sibling, a: Sibling): readonly Mark[] => {
  if (r.type === 'same') return [];
  const sibling = r.type === 'added' ? r.after : r.before;
  // Text cannot be marked by itself: the elements around it are.
  if (sibling.kind === TEXT)
    return [
      { side: 'before', node: b.node, change: 'changed' },
      { side: 'after', node: a.node, change: 'changed' },
    ];
  if (r.type === 'changed') return element(r.before, r.after);
  return [{ side: r.type === 'added' ? 'after' : 'before', node: sibling.node, change: r.type }];
};

const children = (b: Sibling, a: Sibling): readonly Mark[] => {
  const all = { before: b.children, after: a.children };
  const found = anchors(all);
  const ends: readonly Anchor[] = [...found, [all.before.length, all.after.length]];
  return ends.flatMap(([i, j], n) => {
    const [fromBefore, fromAfter] = found[n - 1] ?? [-1, -1];
    const gap = { before: all.before.slice(fromBefore + 1, i), after: all.after.slice(fromAfter + 1, j) };
    return pairGap(gap).flatMap((r) => row(r, b, a));
  });
};

export const htmlChanges = (before: HtmlNode, after: HtmlNode): HtmlChanges => {
  const marks = element(keyed(before, 0), keyed(after, 0));
  const of = (side: Mark['side']): ReadonlyMap<HtmlNode, Change> =>
    new Map(marks.flatMap((m) => (m.side === side ? [[m.node, m.change] as const] : [])));
  return { before: of('before'), after: of('after') };
};
