import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterRows } from '../../src/core/graph/filter';
import type { GraphRow } from '../../src/core/graph/layout';

const row = (hash: string, ...parents: string[]): GraphRow => ({ hash, parents });

const hashes = (rows: readonly GraphRow[]): string[] => rows.map((r) => r.hash);

// A merge whose two sides are both partly dropped:
//   a1 → e4 → b7 (merge of 9c and 5d); 9c → 3f; 5d → 3f; 3f → 7a → 0d
const history = [
  row('a1', 'e4'),
  row('e4', 'b7'),
  row('b7', '9c', '5d'),
  row('9c', '3f'),
  row('5d', '3f'),
  row('3f', '7a'),
  row('7a', '0d'),
  row('0d'),
];

test('graph filter: only the kept rows stay, in their order', () => {
  const rows = filterRows(history, new Set(['e4', '5d', '3f', '7a']));
  assert.deepEqual(hashes(rows), ['e4', '5d', '3f', '7a']);
});

test('graph filter: a dropped parent is followed along its first parents to the nearest kept ancestor', () => {
  const rows = filterRows(history, new Set(['e4', '5d', '3f', '7a']));
  const byHash = new Map(rows.map((r) => [r.hash, r]));
  // The merge b7 is passed over by its first parent 9c: its second parent 5d is not followed.
  assert.deepEqual(byHash.get('e4')?.parents, ['3f']);
  assert.deepEqual(byHash.get('5d')?.parents, ['3f']);
  assert.deepEqual(byHash.get('3f')?.parents, ['7a']);
  // The dropped root ends the history: nothing to link to.
  assert.deepEqual(byHash.get('7a')?.parents, []);
});

test('graph filter: each link counts the dropped commits between its two ends', () => {
  const rows = filterRows(history, new Set(['e4', '5d', '3f', '7a']));
  const e4 = rows.find((r) => r.hash === 'e4');
  assert.deepEqual(e4?.gaps, { '3f': 2 });
});

test('graph filter: a kept commit has no more links than parents, however many merges are dropped', () => {
  const merges = [
    row('m', 'x', 'y'),
    row('x', 'p', 'q'),
    row('y', 'q', 'r'),
    row('p', 't'),
    row('q', 't'),
    row('r', 't'),
    row('t'),
  ];
  const rows = filterRows(merges, new Set(['m', 't']));
  assert.deepEqual(rows[0]?.parents, ['t']);
  assert.deepEqual(rows[0]?.gaps, { t: 2 });
});

test('graph filter: two parents that lead to the same kept commit make one link, with the fewer dropped', () => {
  const rows = filterRows(
    [row('m', 'x', 'y'), row('x', 'd'), row('y', 't'), row('d', 't'), row('t')],
    new Set(['m', 't']),
  );
  assert.deepEqual(rows[0]?.parents, ['t']);
  assert.deepEqual(rows[0]?.gaps, { t: 1 });
});

test('graph filter: a link without a dropped commit keeps no count', () => {
  const rows = filterRows(history, new Set(['e4', '5d', '3f', '7a']));
  assert.equal(rows.find((r) => r.hash === '5d')?.gaps, undefined);
  const all = filterRows(history, new Set(hashes(history)));
  assert.deepEqual(all, history);
});

test('graph filter: a direct link to a commit wins over a longer one to the same commit', () => {
  const rows = filterRows([row('m', 't', 'x'), row('x', 't'), row('t')], new Set(['m', 't']));
  assert.deepEqual(rows[0]?.parents, ['t']);
  assert.equal(rows[0]?.gaps, undefined);
});

test('graph filter: a parent outside the loaded commits is linked to as it is, with the dropped ones counted', () => {
  const rows = filterRows([row('a', 'x'), row('x', 'unloaded')], new Set(['a']));
  assert.deepEqual(rows[0]?.parents, ['unloaded']);
  assert.deepEqual(rows[0]?.gaps, { unloaded: 1 });
});

test('graph filter: the uncommitted line joins the nearest kept ancestor', () => {
  const rows = filterRows(
    [{ hash: 'UNCOMMITTED', parents: ['h'], uncommitted: true }, row('h', 'base'), row('base')],
    new Set(['UNCOMMITTED', 'base']),
  );
  assert.deepEqual(rows[0], { hash: 'UNCOMMITTED', parents: ['base'], uncommitted: true, gaps: { base: 1 } });
});
