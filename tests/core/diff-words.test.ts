import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  changedCells,
  changedStrings,
  changedWords,
  editedCells,
  MAX_HIGHLIGHT_LENGTH,
  MAX_HIGHLIGHT_ROWS,
  MAX_TABLE_WORDS_LENGTH,
  MIN_CELL_WORDS_LENGTH,
} from '../../src/core/diff/words';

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

const long = (tag: string, length = MIN_CELL_WORDS_LENGTH): string => `${'x'.repeat(length - tag.length - 1)} ${tag}`;

test('editedCells: joins the changed cells that stand on both sides, and leaves out the ones that do not', () => {
  const [b, a] = [long('old'), long('new')];
  assert.deepEqual(editedCells([['k', b, 'c']], [['k', a]]), [
    { before: { row: 0, col: 1 }, after: { row: 0, col: 1 } },
  ]);
  assert.deepEqual(editedCells([[b]], [[b], [a]]), []);
  assert.deepEqual(
    editedCells(
      Array.from({ length: MAX_HIGHLIGHT_ROWS + 1 }, () => [b]),
      [[a]],
    ),
    [],
  );
});

test('editedCells: leaves out unchanged cells and cells beyond the narrower row, and measures a pair by its longer side', () => {
  const [kept, b, a] = [long('same'), long('old'), long('new')];
  assert.deepEqual(editedCells([[kept, b, long('tail')]], [[kept, a]]), [
    { before: { row: 0, col: 1 }, after: { row: 0, col: 1 } },
  ]);
  assert.equal(editedCells([['short']], [[b]]).length, 1);
  assert.equal(editedCells([[b]], [['short']]).length, 1);
});

test('editedCells: leaves out cells shorter than the minimum, and cells over the length limit', () => {
  assert.equal(
    editedCells([[long('old', MIN_CELL_WORDS_LENGTH - 1)]], [[long('new', MIN_CELL_WORDS_LENGTH - 1)]]).length,
    0,
  );
  assert.equal(editedCells([[long('old', MIN_CELL_WORDS_LENGTH)]], [[long('new', MIN_CELL_WORDS_LENGTH)]]).length, 1);
  assert.equal(
    editedCells([[long('old', MAX_HIGHLIGHT_LENGTH + 1)]], [[long('new', MAX_HIGHLIGHT_LENGTH + 1)]]).length,
    0,
  );
});

test('editedCells: stops taking cells, in reading order, when their lengths would pass the table budget', () => {
  const rows = (tag: string) => Array.from({ length: 12 }, (_, i) => [long(`${tag}${i}`, MAX_HIGHLIGHT_LENGTH)]);
  const taken = editedCells(rows('o'), rows('n'));
  assert.equal(taken.length, Math.floor(MAX_TABLE_WORDS_LENGTH / MAX_HIGHLIGHT_LENGTH));
  assert.deepEqual(
    taken.map((p) => p.before.row),
    Array.from({ length: taken.length }, (_, i) => i),
  );
});

test('changedStrings: marks the items that differ on each side, by index', () => {
  assert.deepEqual(changedStrings(['x', '+', '1'], ['x', '+', '2']), { before: [2], after: [2] });
  assert.deepEqual(changedStrings(['x', '+', '1'], ['x', '-', '1']), { before: [1], after: [1] });
});

test('changedStrings: an inserted item shifts nothing after it', () => {
  assert.deepEqual(changedStrings(['a', 'b', 'c'], ['a', 'x', 'b', 'c']), { before: [], after: [1] });
  assert.deepEqual(changedStrings(['a', 'x', 'b'], ['a', 'b']), { before: [1], after: [] });
});

test('changedStrings: an insertion or a deletion in the middle takes the operator before the item, not after it', () => {
  const split = (text: string): string[] => text.split(' ');
  assert.deepEqual(changedStrings(split('a + b + c'), split('a + x + b + c')), { before: [], after: [1, 2] });
  assert.deepEqual(changedStrings(split('a + x + b'), split('a + b')), { before: [1, 2], after: [] });
  assert.deepEqual(changedStrings(split('a - b - c'), split('a - b - b - c')), { before: [], after: [1, 2] });
  assert.deepEqual(changedStrings(split('x 2 + 2 x + 1'), split('x 2 + 3 x + 2 x + 1')), {
    before: [],
    after: [2, 3, 4],
  });
});

test('changedStrings: an insertion at either end is the same whichever side the ties go to', () => {
  const split = (text: string): string[] => text.split(' ');
  assert.deepEqual(changedStrings(split('a + b'), split('a + b + c')), { before: [], after: [3, 4] });
  assert.deepEqual(changedStrings(split('a + b'), split('x + a + b')), { before: [], after: [0, 1] });
});

test('changedStrings: identical lists have no marks, and a list too long to compare gives undefined', () => {
  assert.deepEqual(changedStrings(['a', 'b'], ['a', 'b']), { before: [], after: [] });
  const limit = Array.from({ length: MAX_HIGHLIGHT_LENGTH }, () => 'x');
  assert.deepEqual(changedStrings(limit, limit), { before: [], after: [] });
  const long = Array.from({ length: MAX_HIGHLIGHT_LENGTH + 1 }, () => 'x');
  assert.equal(changedStrings(long, ['x']), undefined);
  assert.equal(changedStrings(['x'], long), undefined);
});
