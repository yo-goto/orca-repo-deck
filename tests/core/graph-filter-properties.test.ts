import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterRows } from '../../src/core/graph/filter';
import type { GraphRow } from '../../src/core/graph/layout';

// Commit i has up to two parents among the later ones (children come first), or one beyond the end: unloaded.
const history = fc
  .array(fc.tuple(fc.nat(6), fc.nat(6)), { minLength: 1, maxLength: 12 })
  .map((links): readonly GraphRow[] =>
    links.map(([a, b], i) => ({
      hash: `c${i}`,
      parents: [...new Set([a, b].map((n) => `c${i + 1 + n}`))].slice(0, a === b ? 1 : 2),
    })),
  );

const withKept = history.chain((rows) =>
  fc.tuple(fc.constant(rows), fc.array(fc.boolean(), { minLength: rows.length, maxLength: rows.length })),
);

test('invariant: graph-filter-links-stay-between-kept-rows: every link ends on a kept row below it or on an unloaded commit', () => {
  fc.assert(
    fc.property(withKept, ([rows, flags]) => {
      const keep = new Set(rows.flatMap((r, i) => (flags[i] === true ? [r.hash] : [])));
      const all = new Set(rows.map((r) => r.hash));
      const result = filterRows(rows, keep);
      assert.deepEqual(
        result.map((r) => r.hash),
        rows.filter((r) => keep.has(r.hash)).map((r) => r.hash),
      );
      const order = new Map(result.map((r, i) => [r.hash, i]));
      for (const [i, r] of result.entries()) {
        for (const p of r.parents) {
          const at = order.get(p);
          assert.ok(at === undefined ? !all.has(p) : at > i, `${r.hash} -> ${p}`);
        }
        for (const target of Object.keys(r.gaps ?? {})) assert.ok(r.parents.includes(target));
      }
    }),
  );
});

test('invariant: graph-filter-keeps-everything-when-all-match: keeping every row changes nothing', () => {
  fc.assert(
    fc.property(history, (rows) => {
      assert.deepEqual(filterRows(rows, new Set(rows.map((r) => r.hash))), rows);
    }),
  );
});

// What a link of `parent` ends on, found the plain way: one dropped commit after another along the first parents.
const walk = (rows: readonly GraphRow[], keep: ReadonlySet<string>, parent: string) => {
  const byHash = new Map(rows.map((r) => [r.hash, r]));
  let at: string | undefined = parent;
  let dropped = 0;
  while (at !== undefined && byHash.has(at) && !keep.has(at)) {
    dropped++;
    at = byHash.get(at)?.parents[0];
  }
  return at === undefined ? undefined : { target: at, dropped };
};

test('invariant: graph-filter-gaps-count-the-first-parent-line: a link ends where the first parents of the dropped commits lead, and counts them', () => {
  fc.assert(
    fc.property(withKept, ([rows, flags]) => {
      const keep = new Set(rows.flatMap((r, i) => (flags[i] === true ? [r.hash] : [])));
      for (const r of filterRows(rows, keep)) {
        const expected = new Map<string, number>();
        for (const p of rows.find((x) => x.hash === r.hash)?.parents ?? []) {
          const link = walk(rows, keep, p);
          if (link !== undefined)
            expected.set(link.target, Math.min(expected.get(link.target) ?? Infinity, link.dropped));
        }
        assert.deepEqual(r.parents, [...expected.keys()]);
        assert.deepEqual(r.gaps ?? {}, Object.fromEntries([...expected].filter(([, n]) => n > 0)));
      }
    }),
  );
});
