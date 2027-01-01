import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterRows } from '../../src/core/graph/filter';
import { colourLike, layoutGraph, type GraphRow } from '../../src/core/graph/layout';

const row = (hash: string, parents: string[], gaps?: Record<string, number>): GraphRow => ({
  hash,
  parents,
  ...(gaps && { gaps }),
});

const gapped = (rows: readonly GraphRow[]): string[] =>
  layoutGraph(rows, undefined)
    .paths.filter((p) => p.gapped)
    .map((p) => p.d);

test('layout: a link with dropped commits is dashed, and one without is not', () => {
  const layout = layoutGraph([row('a', ['b'], { b: 2 }), row('b', ['c']), row('c', [])], undefined);
  assert.deepEqual(
    layout.paths.map((p) => [p.d, p.gapped]),
    [
      ['M12,12L12,36', true],
      ['M12,36L12,60', false],
    ],
  );
});

test('layout: a dashed link stays dashed down to the commit it reaches', () => {
  const rows = [row('a', ['d'], { d: 1 }), row('b', ['e']), row('e', []), row('d', [])];
  assert.deepEqual(gapped(rows), ['M12,12L12,84']);
});

test('layout: a link that bends to another lane is dashed', () => {
  const rows = [row('a', ['b', 'c'], { c: 3 }), row('b', ['d']), row('c', ['d']), row('d', [])];
  assert.deepEqual(gapped(rows), ['M12,12C12,26.4 28,21.6 28,36', 'M28,36L28,60']);
});

test('layout: a link without dropped commits that joins a dashed one makes the lane solid from there on', () => {
  const rows = [row('a', ['t'], { t: 1 }), row('m', ['t']), row('t', [])];
  assert.deepEqual(gapped(rows), ['M12,12L12,36']);
});

test('layout: a link that skips commits and joins a solid lane does not make the lane dashed', () => {
  const rows = [row('a', ['t']), row('m', ['t'], { t: 1 }), row('x', []), row('t', [])];
  // Only the bend of the link that skips: the lane below it was solid before.
  assert.equal(gapped(rows).length, 1);
  assert.equal(gapped(rows)[0]?.includes('C'), true);
});

const colours = (rows: readonly GraphRow[]): Record<string, number> =>
  Object.fromEntries(layoutGraph(rows, undefined).nodes.map((n, i) => [rows[i]?.hash ?? '', n.colour]));

test('layout: a row that carries a colour is drawn in it, with the link that leads to it', () => {
  const rows: readonly GraphRow[] = [
    { hash: 'a', parents: ['b'], colour: 5 },
    { hash: 'b', parents: [], colour: 5 },
  ];
  const layout = layoutGraph(rows, undefined);
  assert.deepEqual(
    layout.nodes.map((n) => n.colour),
    [5, 5],
  );
  assert.deepEqual(
    layout.paths.map((p) => p.colour),
    [5],
  );
});

test('layout: two lanes open together do not take the same colour, even when both rows carry it', () => {
  const rows: readonly GraphRow[] = [
    { hash: 'a', parents: ['b', 'c'], colour: 0 },
    { hash: 'b', parents: [], colour: 1 },
    { hash: 'c', parents: [], colour: 1 },
  ];
  const { b, c } = colours(rows);
  assert.equal(b, 1);
  assert.notEqual(c, b);
});

// Two branches side by side, so that the lanes (and with them the colours) differ once some commits are gone.
const branches: readonly GraphRow[] = [
  { hash: 'm', parents: ['x2', 'y2'] },
  { hash: 'x2', parents: ['x1'] },
  { hash: 'y2', parents: ['y1'] },
  { hash: 'x1', parents: ['base'] },
  { hash: 'y1', parents: ['base'] },
  { hash: 'base', parents: [] },
];

test('layout: a filtered graph keeps the colours that its commits had before the filter', () => {
  const full = colours(branches);
  const kept = filterRows(branches, new Set(['m', 'y1']));
  const hinted = colours(colourLike(kept, branches, undefined));
  for (const [hash, colour] of Object.entries(hinted)) assert.equal(colour, full[hash], hash);
  // Without the hints y1 moves to the first lane when the line of x is dropped, and takes its colour.
  assert.notEqual(colours(kept)['y1'], full['y1']);
});

test('layout: colourLike gives a row nothing when the full graph does not have it', () => {
  const rows = colourLike([{ hash: 'other', parents: [] }], branches, undefined);
  assert.equal(rows[0]?.colour, undefined);
});

test('layout: a first parent goes on in the colour of its commit, even when a lower colour is free', () => {
  // a and b run side by side (colours 0 and 1); a ends at z, which frees colour 0 while b's line goes on.
  const rows: readonly GraphRow[] = [row('a', ['z']), row('b', ['y']), row('z', []), row('y', ['w']), row('w', [])];
  const { a, b, y, w } = colours(rows);
  assert.deepEqual([a, b], [0, 1]);
  assert.deepEqual([y, w], [1, 1]);
});

test('layout: an uncommitted link that skips commits is dotted on its first row and a gap link below it', () => {
  const layout = layoutGraph(
    [{ hash: 'U', parents: ['base'], uncommitted: true, gaps: { base: 1 } }, row('x', []), row('base', [])],
    undefined,
  );
  assert.deepEqual(
    layout.paths.map((p) => [p.d, p.committed, p.gapped]),
    [
      ['M12,12L12,36', false, true],
      ['M12,36L12,60', true, true],
    ],
  );
});
