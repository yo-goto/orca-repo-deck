import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  type Cell,
  changedCells,
  unpairedColumns,
  unpairedRows,
  changedStrings,
  changedWords,
  editedCells,
  MAX_HIGHLIGHT_LENGTH,
  MAX_HIGHLIGHT_ROWS,
  MAX_JOINED_GAP,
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

const markedWords = (before: string, after: string): readonly (readonly string[])[] => {
  const marks = changedWords(before, after);
  return [sliced(before, marks?.before ?? []), sliced(after, marks?.after ?? [])];
};

test('changedWords: a common word no longer than the changes on both sides of it is marked with them', () => {
  assert.deepEqual(markedWords('keep brown of foxes here', 'keep green of birds here'), [
    ['brown of foxes'],
    ['green of birds'],
  ]);
  assert.deepEqual(markedWords('keep abc the def here', 'keep uvw the xyz here'), [['abc the def'], ['uvw the xyz']]);
  assert.deepEqual(markedWords('今日は東京の会議です', '今日は大阪の展示です'), [['東京の会議'], ['大阪の展示']]);
});

test('changedWords: a common word longer than the change on either side of it stays unmarked', () => {
  assert.deepEqual(markedWords('ab the lengthy', 'xy the another'), [
    ['ab', 'lengthy'],
    ['xy', 'another'],
  ]);
  assert.deepEqual(markedWords('lengthy the ab', 'another the xy'), [
    ['lengthy', 'ab'],
    ['another', 'xy'],
  ]);
});

test('changedWords: a change counts by its longer side, so words that replace nothing are joined too', () => {
  assert.deepEqual(markedWords('start brown of foxes end', 'start of end'), [['brown of foxes'], ['of']]);
});

test('changedWords: joins across a change that only one side has, at the start of the text too', () => {
  assert.deepEqual(markedWords('keep abc of here', 'keep uvw of inserted here'), [['abc of'], ['uvw of inserted']]);
  assert.deepEqual(markedWords('brown of foxes here', 'of birds here'), [['brown of foxes'], ['of birds']]);
  assert.deepEqual(markedWords('of birds here', 'brown of foxes here'), [['of birds'], ['brown of foxes']]);
});

test('changedWords: joined marks count as one change for the common words beside them', () => {
  assert.deepEqual(markedWords('ab of cd middle elephant', 'uv of xy middle dinosaur'), [
    ['ab of cd middle elephant'],
    ['uv of xy middle dinosaur'],
  ]);
});

test('changedWords: common words over the limit stay unmarked between changes of any length', () => {
  const text = (word: string, gap: number): string => `${word.repeat(40)} ${'k'.repeat(gap)} ${word.repeat(40)}`;
  assert.equal(markedWords(text('a', MAX_JOINED_GAP), text('b', MAX_JOINED_GAP))[0]?.length, 1);
  assert.equal(markedWords(text('a', MAX_JOINED_GAP + 1), text('b', MAX_JOINED_GAP + 1))[0]?.length, 2);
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

const column = (col: number, rows: readonly number[]) => rows.map((row) => ({ row, col }));

type Marked = { readonly before: readonly Cell[]; readonly after: readonly Cell[] };

const byPosition = (cells: readonly Cell[]): readonly Cell[] =>
  [...cells].sort((x, y) => x.row - y.row || x.col - y.col);

const assertMarks = (actual: Marked | undefined, expected: Marked): void => {
  assert.notEqual(actual, undefined);
  assert.deepEqual(
    { before: byPosition(actual?.before ?? []), after: byPosition(actual?.after ?? []) },
    { before: byPosition(expected.before), after: byPosition(expected.after) },
  );
};

test('changedCells: an inserted column is marked whole on the after side, and the cells to its right stay unmarked', () => {
  const before = [
    ['name', 'type', 'default'],
    ['a', 'string', 'x'],
    ['b', 'number', '0'],
  ];
  const after = [
    ['name', 'type', 'required', 'default'],
    ['a', 'string', 'yes', 'x'],
    ['b', 'number', 'yes', '0'],
  ];
  assertMarks(changedCells(before, after), { before: [], after: column(2, [0, 1, 2]) });
});

test('changedCells: a removed column is marked whole on the before side', () => {
  const before = [
    ['name', 'required', 'default'],
    ['a', 'yes', 'x'],
  ];
  const after = [
    ['name', 'default'],
    ['a', 'x'],
  ];
  assertMarks(changedCells(before, after), { before: column(1, [0, 1]), after: [] });
});

test('changedCells: a removed column and an edited cell in another column are marked apart', () => {
  const before = [
    ['name', 'required', 'type'],
    ['a', 'yes', 'string'],
    ['b', 'yes', 'number'],
  ];
  const after = [
    ['name', 'type'],
    ['a', 'string'],
    ['b', 'int'],
  ];
  assertMarks(changedCells(before, after), {
    before: [...column(1, [0, 1, 2]), { row: 2, col: 2 }],
    after: [{ row: 2, col: 1 }],
  });
});

test('changedCells: rows still match when a column is inserted and a row is added in the same change', () => {
  const before = [
    ['name', 'default'],
    ['a', 'x'],
    ['c', 'z'],
  ];
  const after = [
    ['name', 'required', 'default'],
    ['a', 'yes', 'x'],
    ['b', 'no', 'y'],
    ['c', 'yes', 'z'],
  ];
  assertMarks(changedCells(before, after), {
    before: [],
    after: [...column(1, [0, 1, 2, 3]), { row: 2, col: 0 }, { row: 2, col: 2 }],
  });
});

test('changedCells: tables whose headings share nothing are compared by column position, as before', () => {
  const before = [
    ['Key', 'Value'],
    ['a', '1'],
  ];
  const after = [
    ['キー', '値'],
    ['a', '2'],
  ];
  assertMarks(changedCells(before, after), {
    before: [...column(0, [0]), ...column(1, [0, 1])],
    after: [...column(0, [0]), ...column(1, [0, 1])],
  });
});

test('editedCells: compares the words of the same column after a column is inserted', () => {
  const [b, a] = [long('old'), long('new')];
  const before = [
    ['name', 'note'],
    ['a', b],
  ];
  const after = [
    ['name', 'required', 'note'],
    ['a', 'yes', a],
  ];
  assert.deepEqual(editedCells(before, after), [{ before: { row: 1, col: 1 }, after: { row: 1, col: 2 } }]);
});

test('changedCells: a cell a short row lacks is marked on the side that has it, and an empty cell is not a missing one', () => {
  const heading = ['h1', 'h2'];
  assertMarks(changedCells([heading, ['a']], [heading, ['a', 'b']]), { before: [], after: [{ row: 1, col: 1 }] });
  assertMarks(changedCells([heading, ['a', 'b']], [heading, ['a']]), { before: [{ row: 1, col: 1 }], after: [] });
  assertMarks(changedCells([heading, ['a']], [heading, ['a', '']]), { before: [], after: [{ row: 1, col: 1 }] });
});

test('changedCells: cells are told apart by their columns, not by the text they add up to', () => {
  const heading = ['h1', 'h2'];
  assertMarks(changedCells([heading, ['a', 'b']], [heading, ['ab', '']]), {
    before: [
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ],
    after: [
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ],
  });
});

test('changedCells: a column only the wider table has is marked in the rows that reach it', () => {
  assertMarks(changedCells([['h1', 'h2'], ['a']], [['h1'], ['a']]), { before: [{ row: 0, col: 1 }], after: [] });
});

test('editedCells: leaves out a cell a short row lacks, on either side', () => {
  const [heading, text] = [['h1', 'h2'], long('text')];
  assert.deepEqual(editedCells([heading, ['a']], [heading, ['a', text]]), []);
  assert.deepEqual(editedCells([heading, ['a', text]], [heading, ['a']]), []);
});

test('editedCells: lists the pairs in the order of the columns, also when a column stands by position in a gap', () => {
  const [b, a] = [long('old'), long('new')];
  const before = [
    ['k', 'x', 'z'],
    ['1', b, b],
  ];
  const after = [
    ['k', 'y', 'z'],
    ['1', a, a],
  ];
  assert.deepEqual(editedCells(before, after), [
    { before: { row: 1, col: 1 }, after: { row: 1, col: 1 } },
    { before: { row: 1, col: 2 }, after: { row: 1, col: 2 } },
  ]);
});

test('changedCells: a table against an empty one is marked whole, once per cell', () => {
  const table = [
    ['h1', 'h2'],
    ['a', 'b'],
  ];
  const cells = [0, 1].flatMap((row) => [0, 1].map((col) => ({ row, col })));
  assertMarks(changedCells([], table), { before: [], after: cells });
  assertMarks(changedCells(table, []), { before: cells, after: [] });
});

test('unpaired columns: names the columns that only one side has, by their index on that side', () => {
  const before = [
    ['a', 'b', 'c'],
    ['1', '2', '3'],
  ];
  const after = [
    ['a', 'x', 'b', 'c'],
    ['1', '9', '2', '3'],
  ];
  assert.deepEqual(unpairedColumns(before, after), { before: [], after: [1] });
  assert.deepEqual(unpairedColumns(after, before), { before: [1], after: [] });
});

test('unpaired columns: a heading that was renamed is a pair, and a column that moved is one removed and one added', () => {
  assert.deepEqual(
    unpairedColumns(
      [
        ['a', 'b'],
        ['1', '2'],
      ],
      [
        ['a', 'z'],
        ['1', '2'],
      ],
    ),
    { before: [], after: [] },
  );
  assert.deepEqual(
    unpairedColumns(
      [
        ['a', 'b', 'c'],
        ['1', '2', '3'],
      ],
      [
        ['b', 'c', 'a'],
        ['2', '3', '1'],
      ],
    ),
    {
      before: [0],
      after: [2],
    },
  );
});

test('unpaired rows: names the rows that only one side has, by their index on that side', () => {
  const before = [
    ['a', 'b'],
    ['1', '2'],
    ['3', '4'],
  ];
  const after = [
    ['a', 'b'],
    ['1', '2'],
    ['9', '9'],
    ['3', '4'],
  ];
  assert.deepEqual(unpairedRows(before, after), { before: [], after: [2] });
  assert.deepEqual(unpairedRows(after, before), { before: [2], after: [] });
});

test('unpaired rows: a row that was edited is a pair with the row it came from, and only the extra ones are unpaired', () => {
  const before = [
    ['a', 'b'],
    ['1', '2'],
    ['3', '4'],
  ];
  assert.deepEqual(
    unpairedRows(before, [
      ['a', 'b'],
      ['1', '9'],
      ['3', '4'],
    ]),
    { before: [], after: [] },
  );
  assert.deepEqual(
    unpairedRows(before, [
      ['a', 'b'],
      ['7', '7'],
      ['8', '8'],
      ['3', '4'],
    ]),
    { before: [], after: [2] },
  );
  assert.deepEqual(unpairedRows(before, [['a', 'b']]), { before: [1, 2], after: [] });
});
