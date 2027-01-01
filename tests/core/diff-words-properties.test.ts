import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  changedCells,
  changedStrings,
  changedWords,
  unpairedColumns,
  unpairedRows,
  MAX_JOINED_GAP,
} from '../../src/core/diff/words';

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

test('invariant: word-marks-no-short-gap: the common text between two marks is longer than the limit or than one of the marks', () => {
  const words = fc.array(fc.record({ length: fc.integer({ min: 1, max: 12 }), edited: fc.boolean() }), {
    maxLength: 12,
  });
  fc.assert(
    fc.property(words, (list) => {
      // Each word is unique, so that the only way to match the two texts is word by word.
      const word = (i: number, length: number): string => String.fromCharCode(97 + i).repeat(length);
      const before = list.map(({ length }, i) => word(i, length)).join(' ');
      const after = list.map(({ length, edited }, i) => (edited ? word(i + 12, length) : word(i, length))).join(' ');
      const marks = changedWords(before, after);
      assert.deepEqual(marks?.before, marks?.after);
      const ranges = marks?.before ?? [];
      for (const [i, [from, to]] of ranges.slice(1).entries()) {
        const [start, end] = ranges[i] ?? [0, 0];
        const gap = before.slice(end, from).trim().length;
        assert.ok(gap > Math.min(MAX_JOINED_GAP, end - start, to - from));
      }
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

test('invariant: unpaired-inserted-line: a column or a row inserted anywhere is the only one unpaired, on the side that has it', () => {
  // Every heading and every row begins with its own number, so that the only way to pair them is by that.
  const table = fc
    .tuple(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 1, max: 5 }))
    .chain(([width, height]) =>
      fc.tuple(
        fc.constant(width),
        fc.constant(height),
        fc.integer({ min: 0, max: width }),
        fc.integer({ min: 1, max: height }),
      ),
    );
  fc.assert(
    fc.property(table, ([width, height, col, row]) => {
      const before = Array.from({ length: height + 1 }, (_, r) =>
        Array.from({ length: width }, (_, c) => (r === 0 ? `h${c}` : `r${r}c${c}`)),
      );
      const withColumn = before.map((cells, r) => [
        ...cells.slice(0, col),
        r === 0 ? 'new-heading' : `n${r}`,
        ...cells.slice(col),
      ]);
      assert.deepEqual(unpairedColumns(before, withColumn), { before: [], after: [col] });
      assert.deepEqual(unpairedColumns(withColumn, before), { before: [col], after: [] });
      const withRow = [...before.slice(0, row + 1), before[0]!.map((_, c) => `new-row${c}`), ...before.slice(row + 1)];
      assert.deepEqual(unpairedRows(before, withRow), { before: [], after: [row + 1] });
      assert.deepEqual(unpairedRows(withRow, before), { before: [row + 1], after: [] });
      assert.deepEqual(unpairedRows(before, before), { before: [], after: [] });
      assert.deepEqual(unpairedColumns(before, before), { before: [], after: [] });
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
