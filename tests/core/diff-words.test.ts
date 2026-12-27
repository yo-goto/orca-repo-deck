import assert from 'node:assert/strict';
import { test } from 'vitest';

import { changedCells, changedWords, MAX_HIGHLIGHT_LENGTH, MAX_HIGHLIGHT_ROWS } from '../../src/core/diff/words';

const sliced = (source: string, ranges: readonly (readonly [number, number])[]): string[] =>
  ranges.map(([from, to]) => source.slice(from, to));

test('changedWords: marks only what differs, in Japanese too', () => {
  const marks = changedWords('The quick brown fox', 'The quick red fox');
  assert.deepEqual(sliced('The quick brown fox', marks?.before ?? []), ['brown']);
  assert.deepEqual(sliced('The quick red fox', marks?.after ?? []), ['red']);
  const ja = changedWords('今日は東京で会議', '今日は大阪で会議');
  assert.deepEqual(sliced('今日は東京で会議', ja?.before ?? []), ['東京']);
});

test('changedWords: a change of blanks only is not marked, and a long text is not compared', () => {
  assert.deepEqual(changedWords('a b', 'a  b'), { before: [], after: [] });
  assert.equal(changedWords('a'.repeat(MAX_HIGHLIGHT_LENGTH + 1), 'b'), undefined);
});

test('changedCells: marks the cells that differ, and the rows that have no counterpart', () => {
  const marks = changedCells(
    [
      ['a', 'b'],
      ['1', '2'],
    ],
    [
      ['a', 'b'],
      ['1', '3'],
      ['4', '5'],
    ],
  );
  assert.deepEqual(marks?.before, [{ row: 1, col: 1 }]);
  assert.deepEqual(marks?.after, [
    { row: 1, col: 1 },
    { row: 2, col: 0 },
    { row: 2, col: 1 },
  ]);
  assert.equal(
    changedCells(
      Array.from({ length: MAX_HIGHLIGHT_ROWS + 1 }, () => ['a']),
      [['a']],
    ),
    undefined,
  );
});

test('changedWords: compares texts of exactly the limit, and refuses when only one side is over it', () => {
  const full = 'a'.repeat(MAX_HIGHLIGHT_LENGTH);
  assert.notEqual(changedWords(full, full), undefined);
  assert.equal(changedWords('b', full + 'a'), undefined);
});

test('changedWords: finds a change among text shared at both ends', () => {
  const marks = changedWords('start one middle two end', 'start one centre two end');
  assert.deepEqual(sliced('start one middle two end', marks?.before ?? []), ['middle']);
  assert.deepEqual(sliced('start one centre two end', marks?.after ?? []), ['centre']);
});

test('changedCells: compares tables of exactly the row limit, and refuses when only the after side is over it', () => {
  const rows = (n: number) => Array.from({ length: n }, () => ['a']);
  assert.notEqual(changedCells(rows(MAX_HIGHLIGHT_ROWS), rows(MAX_HIGHLIGHT_ROWS)), undefined);
  assert.equal(changedCells([['a']], rows(MAX_HIGHLIGHT_ROWS + 1)), undefined);
});

test('changedCells: a cell that exists on one side only is marked on that side only', () => {
  assert.deepEqual(changedCells([['a', 'b']], [['a']]), { before: [{ row: 0, col: 1 }], after: [] });
  assert.deepEqual(changedCells([['a']], [['a', 'b']]), { before: [], after: [{ row: 0, col: 1 }] });
});

test('changedCells: a removed row is marked whole on the before side', () => {
  assert.deepEqual(
    changedCells(
      [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
      ],
      [
        ['a', 'b'],
        ['e', 'f'],
      ],
    ),
    {
      before: [
        { row: 1, col: 0 },
        { row: 1, col: 1 },
      ],
      after: [],
    },
  );
});

test('changedWords: keeps a word shared by the changed middle of both texts unmarked', () => {
  const [before, after] = ['one X two Y three', 'one two Z three'];
  const marks = changedWords(before, after);
  assert.deepEqual(sliced(before, marks?.before ?? []), ['X', 'Y']);
  assert.deepEqual(sliced(after, marks?.after ?? []), ['Z']);
});

test('changedWords: a word moved to the other end is marked on both sides', () => {
  const marks = changedWords('alpha beta gamma', 'gamma alpha beta');
  assert.deepEqual(sliced('alpha beta gamma', marks?.before ?? []), ['gamma']);
  assert.deepEqual(sliced('gamma alpha beta', marks?.after ?? []), ['gamma']);
});
