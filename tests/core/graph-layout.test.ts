import assert from 'node:assert/strict';
import { test } from 'vitest';

import { layoutGraph, type GraphRow } from '../../src/core/graph/layout';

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
