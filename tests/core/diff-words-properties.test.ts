import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { changedCells, changedStrings, changedWords } from '../../src/core/diff/words';

const piece = fc.constantFrom('alpha', 'beta', '東京', '大阪', 'x', ' ', ', ');
const text = fc.array(piece, { maxLength: 14 }).map((p) => p.join(''));

test('invariant: word-marks-identical-text: the same text has nothing marked', () => {
  fc.assert(fc.property(text, (t) => assert.deepEqual(changedWords(t, t), { before: [], after: [] })));
});

test('invariant: word-marks-leave-the-rest: removing the marked words leaves the same text on both sides, up to blanks', () => {
  const without = (source: string, ranges: readonly (readonly [number, number])[]): string =>
    ranges.reduceRight((rest, [from, to]) => rest.slice(0, from) + rest.slice(to), source).replace(/\s+/g, '');
  fc.assert(
    fc.property(text, text, (a, b) => {
      const marks = changedWords(a, b);
      assert.equal(without(a, marks?.before ?? []), without(b, marks?.after ?? []));
    }),
  );
});

test('invariant: cell-marks-identical-grid: the same table has no cell marked', () => {
  const grid = fc.array(fc.array(fc.constantFrom('a', 'b', 'c'), { maxLength: 4 }), { maxLength: 5 });
  fc.assert(fc.property(grid, (g) => assert.deepEqual(changedCells(g, g), { before: [], after: [] })));
});

test('invariant: cell-marks-inserted-column: a column inserted anywhere is the only thing marked, and a column removed the same way is marked on the before side', () => {
  const table = fc.integer({ min: 1, max: 4 }).chain((width) =>
    fc.tuple(
      fc.array(fc.array(fc.constantFrom('a', 'b', 'c'), { minLength: width, maxLength: width }), {
        minLength: 1,
        maxLength: 5,
      }),
      fc.integer({ min: 0, max: width }),
    ),
  );
  fc.assert(
    fc.property(table, ([before, at]) => {
      const after = before.map((row, r) => [...row.slice(0, at), r === 0 ? 'heading' : 'new', ...row.slice(at)]);
      const column = before.map((_, row) => ({ row, col: at }));
      assert.deepEqual(changedCells(before, after), { before: [], after: column });
      assert.deepEqual(changedCells(after, before), { before: column, after: [] });
    }),
  );
});

const lists = fc.array(fc.constantFrom('x', 'y', '1', '+'), { maxLength: 12 });

test('invariant: string-marks-leave-the-rest: removing the marked strings leaves the same list on both sides', () => {
  const without = (list: readonly string[], marked: readonly number[]): readonly string[] =>
    list.filter((_, i) => !marked.includes(i));
  fc.assert(
    fc.property(lists, lists, (a, b) => {
      const marks = changedStrings(a, b);
      assert.deepEqual(without(a, marks?.before ?? []), without(b, marks?.after ?? []));
    }),
  );
});

test('invariant: string-marks-identical-list: the same list has nothing marked', () => {
  fc.assert(fc.property(lists, (list) => assert.deepEqual(changedStrings(list, list), { before: [], after: [] })));
});
