import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  colourLike,
  DEFAULT_GRID,
  graphRows,
  layoutGraph,
  type GraphLayout,
  type GraphRow,
} from '../../src/core/graph/layout';

const grid = DEFAULT_GRID;

// A page of history in topological order: parents come later in the page, or lie beyond it.
// `beyond` is how many hashes past the page a parent may name (0: the whole history is loaded).
const pageOf = (beyond: number) =>
  fc
    .integer({ min: 1, max: 12 })
    .chain((n) =>
      fc
        .tuple(
          ...Array.from({ length: n }, (_, i) =>
            i + 1 <= n - 1 + beyond
              ? fc.uniqueArray(fc.integer({ min: i + 1, max: n - 1 + beyond }), { maxLength: 3 })
              : fc.constant([]),
          ),
        )
        .map((parents): readonly GraphRow[] =>
          parents.map((ps, i) => ({ hash: `c${i}`, parents: ps.map((p) => (p < n ? `c${p}` : `beyond${p}`)) })),
        ),
    );
const history = pageOf(3);

type Point = { readonly lane: number; readonly row: number };
type Edge = { readonly from: Point; readonly to: Point; readonly committed: boolean; readonly colour: number };

const lane = (x: number) => (x - grid.offsetX) / grid.x;
const row = (y: number) => (y - grid.offsetY) / grid.y;
const key = (p: Point) => `${p.lane},${p.row}`;

// Splits the SVG paths back into links between neighbouring rows
const edges = (layout: GraphLayout): readonly Edge[] =>
  layout.paths.flatMap(({ d, committed, colour }) => {
    const n = [...d.matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));
    if (d.includes('C')) {
      const [xa = 0, ya = 0] = n;
      const [xb = 0, yb = 0] = n.slice(-2);
      return [{ from: { lane: lane(xa), row: row(ya) }, to: { lane: lane(xb), row: row(yb) }, committed, colour }];
    }
    const [x = 0, y1 = 0, , y2 = 0] = n;
    return Array.from({ length: row(y2) - row(y1) }, (_, k) => ({
      from: { lane: lane(x), row: row(y1) + k },
      to: { lane: lane(x), row: row(y1) + k + 1 },
      committed,
      colour,
    }));
  });

const reaches = (links: readonly Edge[], from: Point, done: (p: Point) => boolean): boolean => {
  const next = new Map<string, Point[]>();
  for (const e of links) next.set(key(e.from), [...(next.get(key(e.from)) ?? []), e.to]);
  const seen = new Set<string>();
  const walk = (p: Point): boolean => {
    if (done(p)) return true;
    if (seen.has(key(p))) return false;
    seen.add(key(p));
    return (next.get(key(p)) ?? []).some(walk);
  };
  return (next.get(key(from)) ?? []).some(walk);
};

test('invariant: graph-one-node-per-commit-on-row-and-lane: layoutGraph: one node per commit, on its row and on a lane inside the width', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const layout = layoutGraph(commits, commits[0]?.hash);
      assert.equal(layout.nodes.length, commits.length);
      assert.equal(layout.height, commits.length * grid.y);
      for (const [i, node] of layout.nodes.entries()) {
        assert.equal(node.row, i);
        assert.equal(row(node.cy), i);
        assert.ok(Number.isInteger(lane(node.cx)) && lane(node.cx) >= 0);
        assert.ok(node.cx + grid.offsetX <= layout.width);
        assert.equal(node.current, i === 0);
      }
    }),
  );
});

test('invariant: graph-rows-link-to-each-parent: layoutGraph: every commit is linked down to each parent, or to the bottom edge for one beyond the page', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const layout = layoutGraph(commits, undefined);
      const links = edges(layout);
      const at = (i: number): Point => {
        const node = layout.nodes[i];
        assert.ok(node);
        return { lane: lane(node.cx), row: i };
      };
      for (const [i, c] of commits.entries()) {
        for (const p of c.parents) {
          const j = commits.findIndex((x) => x.hash === p);
          const target = j < 0 ? (q: Point) => q.row === commits.length : (q: Point) => key(q) === key(at(j));
          assert.ok(reaches(links, at(i), target), `${c.hash} -> ${p}`);
        }
      }
    }),
  );
});

test('invariant: graph-lines-continuous-between-commits: layoutGraph: lines neither start nor stop between commits', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const layout = layoutGraph(commits, undefined);
      const links = edges(layout);
      const nodes = new Set(layout.nodes.map((n) => key({ lane: lane(n.cx), row: n.row })));
      const tops = new Set(links.map((e) => key(e.from)));
      const bottoms = new Set(links.map((e) => key(e.to)));
      for (const e of links) {
        assert.ok(nodes.has(key(e.from)) || bottoms.has(key(e.from)), `starts at ${key(e.from)}`);
        assert.ok(e.to.row === commits.length || nodes.has(key(e.to)) || tops.has(key(e.to)), `stops at ${key(e.to)}`);
      }
    }),
  );
});

test('invariant: graph-uncommitted-only-top-row-and-link: layoutGraph: only the uncommitted row and its link are drawn as uncommitted', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const { rows } = graphRows(commits, commits[0]?.hash, { branch: '', dirty: true });
      const layout = layoutGraph(rows, commits[0]?.hash);
      for (const [i, n] of layout.nodes.entries()) assert.equal(n.committed, i !== 0);
      for (const e of edges(layout)) assert.equal(e.committed, e.from.row !== 0);
    }),
  );
});

test('invariant: graph-first-parent-continues-straight: layoutGraph: a first parent nobody else waits for continues straight down the lane of the commit', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const layout = layoutGraph(commits, undefined);
      const straight = new Set(
        edges(layout)
          .filter((e) => e.from.lane === e.to.lane)
          .map((e) => key(e.from)),
      );
      for (const [i, c] of commits.entries()) {
        const [first] = c.parents;
        const node = layout.nodes[i];
        if (first === undefined || node === undefined) continue;
        const waited = commits.slice(0, i).some((k) => k.parents.includes(first));
        if (!waited) assert.ok(straight.has(key({ lane: lane(node.cx), row: i })), `${c.hash} -> ${first}`);
      }
    }),
  );
});

test('invariant: graph-full-history-no-line-off-bottom: layoutGraph: with the whole history loaded, no line runs off the bottom edge', () => {
  fc.assert(
    fc.property(pageOf(0), (commits) => {
      const layout = layoutGraph(commits, undefined);
      assert.ok(edges(layout).every((e) => e.to.row < commits.length));
    }),
  );
});

test('invariant: graph-colour-hints-reproduce-the-layout: layoutGraph: asking for the colours a layout has gives the same colours back', () => {
  fc.assert(
    fc.property(history, (commits) => {
      const colours = (rows: readonly GraphRow[]) => layoutGraph(rows, undefined).nodes.map((n) => n.colour);
      assert.deepEqual(colours(colourLike(commits, commits, undefined)), colours(commits));
    }),
  );
});

const askingColours = history.chain((commits) =>
  fc
    .array(fc.integer({ min: 0, max: 3 }), { minLength: commits.length, maxLength: commits.length })
    .map((cs): readonly GraphRow[] => commits.map((c, i) => ({ ...c, colour: cs[i] ?? 0 }))),
);

test('invariant: graph-colour-hints-keep-lanes-apart: layoutGraph: whatever colours rows ask for, lanes that run side by side between two rows do not share one', () => {
  fc.assert(
    fc.property(askingColours, (commits) => {
      const coloursByLane = new Map<string, Set<number>>();
      for (const e of edges(layoutGraph(commits, undefined))) {
        const key = `${e.from.row}:${e.to.lane}`;
        coloursByLane.set(key, new Set([...(coloursByLane.get(key) ?? []), e.colour]));
      }
      // One lane, one colour; and no colour on two lanes of the same stretch.
      for (const set of coloursByLane.values()) assert.equal(set.size, 1);
      const rowsOf = new Map<number, number[]>();
      for (const [key, set] of coloursByLane) {
        const row = Number(key.split(':')[0]);
        rowsOf.set(row, [...(rowsOf.get(row) ?? []), ...set]);
      }
      for (const colours of rowsOf.values()) assert.equal(new Set(colours).size, colours.length);
    }),
  );
});

test('invariant: graph-colour-hints-tip-takes-asked-colour-unless-an-open-lane-holds-it: layoutGraph: a commit that no lane waits for has the colour it asks for, unless a lane open at its row has that colour', () => {
  fc.assert(
    fc.property(askingColours, (commits) => {
      const layout = layoutGraph(commits, undefined);
      const links = edges(layout);
      for (const [i, n] of layout.nodes.entries()) {
        const asks = commits[i]?.colour;
        const waited = links.some((e) => e.to.row === n.row && e.to.lane === lane(n.cx));
        if (waited || n.colour === asks) continue;
        assert.ok(links.some((e) => e.to.row === n.row && e.colour === asks));
      }
    }),
  );
});
