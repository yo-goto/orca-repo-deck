import type { GraphRow } from './layout';

/** Where a link ends, and how many dropped commits it passes over on the way. */
type Link = { readonly target: string; readonly dropped: number };

const nearest = (a: Link | undefined, b: Link): Link => (a === undefined || b.dropped < a.dropped ? b : a);

/**
 * Keeps the rows in `keep` and links each to the nearest kept ancestors instead of its parents. A dropped
 * parent is followed along its first parents only, so a kept row has at most as many links as parents,
 * however many merges lie between it and the commits below. A link that passes over commits records how
 * many in `gaps`. `rows` are in topological order (children first). Parents that are not among `rows`
 * (history beyond what is loaded) are linked to as they are.
 */
export const filterRows = (rows: readonly GraphRow[], keep: ReadonlySet<string>): readonly GraphRow[] => {
  const dropped = new Set(rows.flatMap((r) => (keep.has(r.hash) ? [] : [r.hash])));
  // Parents come after their children, so walking backwards finds every parent already worked out.
  const ends = [...rows].reverse().reduce<ReadonlyMap<string, Link | undefined>>((acc, r) => {
    if (!dropped.has(r.hash)) return acc;
    const first = r.parents[0];
    const next = first === undefined ? undefined : dropped.has(first) ? acc.get(first) : { target: first, dropped: 0 };
    return new Map([...acc, [r.hash, next && { target: next.target, dropped: next.dropped + 1 }]]);
  }, new Map());
  return rows
    .filter((r) => keep.has(r.hash))
    .map((r): GraphRow => {
      const links = r.parents.flatMap((p) => {
        const link = dropped.has(p) ? ends.get(p) : { target: p, dropped: 0 };
        return link === undefined ? [] : [link];
      });
      const byTarget = links.reduce<ReadonlyMap<string, Link>>(
        (acc, link) => new Map([...acc, [link.target, nearest(acc.get(link.target), link)]]),
        new Map(),
      );
      const gaps = Object.fromEntries(
        [...byTarget.values()].flatMap((l) => (l.dropped > 0 ? [[l.target, l.dropped] as const] : [])),
      );
      return {
        ...r,
        parents: [...byTarget.keys()],
        ...(Object.keys(gaps).length > 0 && { gaps }),
      };
    });
};
