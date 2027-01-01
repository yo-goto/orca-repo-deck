import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { COLUMN_LIMITS, FOLD_CONTEXT, MIN_FOLD_UNITS } from '../../src/core/diff/fold-runs';

const win = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of Object.getOwnPropertyNames(win)) {
  if (k in g) continue;
  try {
    g[k] = (win as unknown as Record<string, unknown>)[k];
  } catch {
    // read-only on globalThis
  }
}
g.window = win;
g.document = win.document;
g.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const { renderWithPierre } = await import('../../src/dom/pierre');
const { foldTable } = await import('../../src/dom/fold-table');
const { RENDERED_CSS } = await import('../../src/dom/rendered-diff');

/** A full-context diff, one entry per line, each starting with ' ', '-' or '+'. */
const diffOf = (lines: readonly string[]): string => ['@@ -1 +1 @@', ...lines].join('\n');

type Shown = {
  readonly file?: string;
  readonly truncated?: boolean;
  readonly view?: 'text' | 'rendered';
  readonly mathHighlight?: boolean;
  readonly diagramHighlight?: boolean;
  readonly foldInBlock?: boolean;
};

const root = document.createElement('div');
document.body.append(root);

const show = (
  lines: readonly string[],
  { file = 'doc.md', truncated = false, view, mathHighlight, diagramHighlight, foldInBlock }: Shown = {},
): void =>
  renderWithPierre(root, {
    title: 'unstaged',
    file,
    diff: diffOf(lines),
    truncated,
    layout: 'split',
    ...(view && { view }),
    ...(mathHighlight !== undefined && { mathHighlight }),
    ...(diagramHighlight !== undefined && { diagramHighlight }),
    ...(foldInBlock !== undefined && { foldInBlock }),
  });

const button = (name: string) => [...root.querySelectorAll('button')].find((b) => b.textContent === name);
const rendered = (lines: readonly string[], options: Shown = {}): void => {
  show(lines, options);
  // The choice stays for the next document of the tab.
  button('Rendered')?.click();
};
const sides = (side: 'before' | 'after') => [...root.querySelectorAll(`.md-block.${side}`)];

// Folding the columns of a wide table: the units are the columns, the first one is kept, and rows fold on their own.
const pad2 = (n: number): string => String(n).padStart(2, '0');
const COLS = 15;
// `edits` is keyed `row:col` (both from 1).
const wideTable = (rows: number, edits: Readonly<Record<string, string>> = {}, cols = COLS): string[] => [
  `| name | ${Array.from({ length: cols }, (_, c) => `c${pad2(c + 1)}`).join(' | ')} |`,
  `| - | ${Array.from({ length: cols }, () => '-').join(' | ')} |`,
  ...Array.from(
    { length: rows },
    (_, r) =>
      `| item-${pad2(r + 1)} | ${Array.from({ length: cols }, (_, c) => edits[`${r + 1}:${c + 1}`] ?? `r${r + 1}c${c + 1}`).join(' | ')} |`,
  ),
];
const diffOfTables = (before: readonly string[], after: readonly string[]): string[] => [
  ...before.map((l) => `-${l}`),
  ...after.map((l) => `+${l}`),
];
const tableDiff = (before: readonly string[], after: readonly string[], options: Shown = {}): void =>
  rendered(diffOfTables(before, after), options);

const tableOf = (side: 'before' | 'after'): Element => sides(side)[0]!.querySelector('table')!;
const text = (el: Element): string | undefined => el.textContent?.trim();
const shownHeads = (side: 'before' | 'after'): (string | undefined)[] =>
  [...tableOf(side).querySelectorAll('thead th:not([hidden]):not(.md-fold-col)')].map(text);
const shownRows = (side: 'before' | 'after'): (string | undefined)[] =>
  [...tableOf(side).querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)')].map((tr) =>
    text(tr.firstElementChild!),
  );
const shownCells = (side: 'before' | 'after', row: number): (string | undefined)[] =>
  [...tableOf(side).querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)')[row]!.children]
    .filter((c) => !c.hasAttribute('hidden') && !c.classList.contains('md-fold-col'))
    .map(text);
// The bands of folded columns; an opened run has a band too, with the button to fold it again.
const allBands = (side: 'before' | 'after'): Element[] => [...tableOf(side).querySelectorAll('thead th.md-fold-col')];
const colBands = (side: 'before' | 'after'): Element[] =>
  allBands(side).filter((band) => band.querySelector('.md-fold-label') !== null);
const rowBars = (side: 'before' | 'after'): Element[] => [...tableOf(side).querySelectorAll('tr.md-fold-row')];
const foldedRowBars = (side: 'before' | 'after'): Element[] =>
  rowBars(side).filter((bar) => bar.querySelector('.md-fold-label') !== null);
const openAllRows = (): void => {
  while (foldedRowBars('after').length > 0)
    foldedRowBars('after')[0]!.querySelector<HTMLElement>('[data-action=all]')!.click();
};
const openAllColumns = (): void => {
  while (colBands('after').length > 0) pressCol('after', 0, 'all');
};
// The buttons of a band sit in the cell of its column under the header, which is the first one that shows.
const bandButtons = (band: Element | undefined): HTMLElement[] => {
  const column = band instanceof HTMLTableCellElement ? band.cellIndex + 1 : 0;
  return [
    ...(band?.closest('table')?.querySelectorAll<HTMLElement>(`tbody td.md-fold-col:nth-child(${column}) button`) ??
      []),
  ];
};
const pressCol = (side: 'before' | 'after', band: number, action: string): void => {
  const target = bandButtons(colBands(side)[band]).find((b) => b.dataset['action'] === action);
  assert.ok(target, `no ${action} button in column band ${band}`);
  target.click();
};
const pressRow = (side: 'before' | 'after', bar: number, action: string): void => {
  const target = rowBars(side)[bar]?.querySelector<HTMLElement>(`[data-action=${action}]`);
  assert.ok(target, `no ${action} button in row bar ${bar}`);
  target.click();
};
const actions = (band: Element | undefined): (string | undefined)[] =>
  bandButtons(band).map((b) => b.dataset['action']);
const heads = (from: number, to: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => `c${pad2(from + i)}`);
type Axis = 'row' | 'column';
const blockButton = (side: 'before' | 'after', axis: Axis): string | null | undefined =>
  sides(side)[0]!.querySelector(`.md-fold-tools [data-axis=${axis}]`)?.getAttribute('data-action');
const pressBlock = (side: 'before' | 'after', axis: Axis): void => {
  const target = sides(side)[0]!.querySelector<HTMLElement>(`.md-fold-tools [data-axis=${axis}]`);
  assert.ok(target, `no block button for the ${axis}s`);
  target.click();
};
const blockAxes = (side: 'before' | 'after'): (string | undefined)[] =>
  [...sides(side)[0]!.querySelectorAll<HTMLElement>('.md-fold-tools button')].map((b) => b.dataset['axis']);
const CHANGE = { '3:8': 'changed' } as const;
const { context, step, minUnits } = COLUMN_LIMITS;
const aroundEight = ['name', ...heads(8 - context, 8 + context)];

test('rendered columns: folds the unchanged columns of a wide table around a change and keeps the first column', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.deepEqual(shownHeads('before'), aroundEight);
  assert.equal(colBands('after').length, 2);
});

test('rendered columns: shows the same columns in every row, and the changed cell, in both sides', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  for (const side of ['before', 'after'] as const)
    for (let row = 0; row < 5; row++) assert.equal(shownCells(side, row).length, aroundEight.length);
  assert.deepEqual(shownCells('after', 2), ['item-03', 'r3c7', 'changed', 'r3c9']);
  assert.deepEqual(shownCells('before', 2), ['item-03', 'r3c7', 'r3c8', 'r3c9']);
});

test('rendered columns: keeps the first column when the change is in the last column', () => {
  tableDiff(wideTable(5), wideTable(5, { [`3:${COLS}`]: 'changed' }));
  assert.deepEqual(shownHeads('after'), ['name', ...heads(COLS - context, COLS)]);
  assert.equal(colBands('after').length, 1);
});

test('rendered columns: shows the columns between the first one and a change near it instead of folding fewer than the minimum run', () => {
  tableDiff(wideTable(5), wideTable(5, { '3:3': 'changed' }));
  assert.deepEqual(shownHeads('after'), ['name', ...heads(1, 3 + context)]);
  assert.equal(colBands('after').length, 1);
});

test('rendered columns: does not fold a table narrower than the minimum', () => {
  const cols = minUnits - 2;
  tableDiff(wideTable(5, {}, cols), wideTable(5, { '3:4': 'changed' }, cols));
  assert.equal(colBands('after').length, 0);
  assert.equal(shownHeads('after').length, cols + 1);
});

test('rendered columns: folds a table that is exactly as wide as the minimum', () => {
  const cols = minUnits - 1;
  tableDiff(wideTable(5, {}, cols), wideTable(5, { [`3:${cols}`]: 'changed' }, cols));
  assert.ok(colBands('after').length > 0);
});

test('rendered columns: folds nothing, and adds no button, when the setting to fold is off', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE), { foldInBlock: false });
  assert.equal(colBands('after').length, 0);
  assert.equal(shownHeads('after').length, COLS + 1);
  assert.equal(sides('after')[0]!.querySelectorAll('.md-fold-tools').length, 0);
});

test('rendered columns: folds the same unchanged columns on both sides when a column was added', () => {
  // a column "new" after the first one, and a change in c09, on the after side only
  const withNew = (rows: readonly string[]): string[] =>
    rows.map((line, i) => line.replace(/^\| ([^|]+) \|/, `| $1 | ${i === 0 ? 'new' : i === 1 ? '-' : `n${i}`} |`));
  tableDiff(wideTable(5), withNew(wideTable(5, { '3:9': 'changed' })));
  const originals = (side: 'before' | 'after'): (string | undefined)[] => shownHeads(side).filter((h) => h !== 'new');
  // the columns around the inserted one stay shown too: c01 is next to it
  assert.deepEqual(originals('before'), ['name', 'c01', ...heads(8, 10)]);
  assert.deepEqual(originals('after'), originals('before'));
  // the inserted column is a change on the after side, so it stays shown there, and on the before side there is none
  assert.ok(shownHeads('after').includes('new'));
  assert.ok(!shownHeads('before').includes('new'));
});

test('rendered columns: opens a folded run of columns a few at a time from the side near the change', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  pressCol('after', 0, 'left');
  const expected = ['name', ...heads(8 - context - step, 8 + context)];
  assert.deepEqual(shownHeads('after'), expected);
  assert.deepEqual(shownHeads('before'), expected);
  for (let row = 0; row < 5; row++) assert.equal(shownCells('after', row).length, expected.length);
});

test('rendered columns: opens the columns to the right of a change from the side near the change', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  pressCol('before', 1, 'right');
  const expected = ['name', ...heads(8 - context, 8 + context + step)];
  assert.deepEqual(shownHeads('after'), expected);
  assert.deepEqual(shownHeads('before'), expected);
});

test('rendered columns: opens a whole folded run of columns', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  pressCol('after', 0, 'all');
  assert.deepEqual(shownHeads('after'), ['name', ...heads(1, 8 + context)]);
  assert.equal(colBands('after').length, 1);
  assert.equal(allBands('after').length, 2);
});

test('rendered columns: offers a step toward the change only, and "all", and not a step away from the first column', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  assert.deepEqual(actions(colBands('after')[0]), ['left', 'all']);
  assert.deepEqual(actions(colBands('after')[1]), ['right', 'all']);
});

test('rendered columns: offers only "all" for a run that a step would not leave long enough', () => {
  const cols = 8 + context + (step + 2);
  tableDiff(wideTable(5, {}, cols), wideTable(5, CHANGE, cols));
  assert.deepEqual(actions(colBands('after')[1]), ['all']);
});

test('rendered columns: folds an opened run of columns again, toward the fold that remains', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  pressCol('after', 0, 'left');
  const again = tableOf('after').querySelector<HTMLElement>('[data-action=again]')!;
  assert.equal(again.dataset['toward'], 'right');
  again.click();
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.deepEqual(shownHeads('before'), aroundEight);
});

test('rendered columns: says in words what its band and buttons do', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  const band = colBands('after')[0]!;
  assert.match(band.querySelector('.md-fold-label')?.getAttribute('aria-label') ?? '', /6 unchanged columns/);
  const left = bandButtons(band).find((b) => b.dataset['action'] === 'left');
  assert.match(left?.getAttribute('aria-label') ?? '', /left/);
});

// A band is one tall cell for the rows between two bars of folded rows, and the buttons are in the last.
const bandCells = (side: 'before' | 'after', band: number): HTMLTableCellElement[] => {
  const column = (colBands(side)[band] as HTMLTableCellElement).cellIndex + 1;
  return [
    ...tableOf(side).querySelectorAll<HTMLTableCellElement>(
      `tbody tr:not(.md-fold-row) td.md-fold-col:nth-child(${column})`,
    ),
  ];
};
const joined = (cells: readonly HTMLTableCellElement[]): HTMLTableCellElement[] =>
  cells.filter((cell) => !cell.classList.contains('md-fold-covered'));
const TWO_RUNS = { '15:8': 'changed', '25:8': 'changed' } as const;

test('rendered columns: a band is one cell for each run of shown rows, the height of the run', () => {
  tableDiff(wideTable(30), wideTable(30, TWO_RUNS));
  for (const side of ['before', 'after'] as const) {
    const cells = joined(bandCells(side, 0));
    assert.deepEqual(
      cells.map((cell) => cell.rowSpan),
      [2 * FOLD_CONTEXT + 1, 2 * FOLD_CONTEXT + 1],
    );
    assert.ok(cells.every((cell) => cell.closest('tr')!.getAttribute('hidden') === null));
  }
});

test('rendered columns: the buttons of a band are in its last cell, at the foot of the band, and the label in the header', () => {
  tableDiff(wideTable(30), wideTable(30, TWO_RUNS));
  const [first, last] = joined(bandCells('after', 0));
  assert.ok(last!.querySelector('[data-action=all]'));
  assert.equal(first!.querySelectorAll('button').length, 0);
  assert.equal(colBands('after')[0]!.querySelectorAll('button').length, 0);
  assert.ok(colBands('after')[0]!.querySelector('.md-fold-label'));
});

test('rendered columns: the cells of a band join again when the rows open and fold', () => {
  tableDiff(wideTable(30), wideTable(30, TWO_RUNS));
  pressBlock('after', 'row');
  const opened = joined(bandCells('after', 0));
  assert.equal(
    opened.reduce((sum, cell) => sum + cell.rowSpan, 0),
    30,
  );
  assert.ok(opened.at(-1)!.querySelector('[data-action=all]'));
  assert.equal(opened.filter((cell) => cell.querySelector('button') !== null).length, 1);
  pressBlock('after', 'row');
  assert.deepEqual(
    joined(bandCells('after', 0)).map((cell) => cell.rowSpan),
    [2 * FOLD_CONTEXT + 1, 2 * FOLD_CONTEXT + 1],
  );
});

test('rendered columns: a bar of rows that are opened again cuts the band, as a bar of folded rows does', () => {
  tableDiff(wideTable(30), wideTable(30, TWO_RUNS));
  openAllRows();
  const spans = joined(bandCells('after', 0)).map((cell) => cell.rowSpan);
  assert.ok(spans.length > 1);
  assert.equal(
    spans.reduce((a, b) => a + b, 0),
    30,
  );
});

test('rendered columns: the buttons of a band stay in a cell that shows when the rows above are folded', () => {
  tableDiff(wideTable(30), wideTable(30, { '25:8': 'changed' }));
  const [only] = joined(bandCells('after', 0));
  assert.ok(only!.querySelector('[data-action=all]'));
  assert.ok(only!.closest('tr')!.getAttribute('hidden') === null);
});

// Rows and columns fold on their own: what shows is the open rows times the open columns.
const BIG = { '15:8': 'changed' } as const;
const aroundFifteen = Array.from({ length: 2 * FOLD_CONTEXT + 1 }, (_, i) => `item-${pad2(15 - FOLD_CONTEXT + i)}`);

test('rendered columns: a long and wide table folds its rows and its columns at once', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.equal(shownCells('after', 2).length, aroundEight.length);
  assert.equal(rowBars('after').length, 2);
  assert.equal(colBands('after').length, 2);
});

test('rendered columns: opening columns leaves the rows as they were, and opening rows leaves the columns as they were', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  pressCol('after', 0, 'all');
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.deepEqual(shownHeads('after'), ['name', ...heads(1, 8 + context)]);
  pressRow('after', 0, 'all');
  assert.deepEqual(shownHeads('after'), ['name', ...heads(1, 8 + context)]);
  assert.equal(shownRows('after')[0], 'item-01');
  assert.equal(shownCells('after', 0).length, 1 + 8 + context);
});

test('rendered columns: a bar of folded rows spans the shown cells of the table, whatever the columns are', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  const span = (): number => (rowBars('after')[0]!.firstElementChild as HTMLTableCellElement).colSpan;
  const shown = (): number => shownHeads('after').length + allBands('after').length;
  assert.equal(span(), shown());
  pressCol('after', 0, 'all');
  assert.equal(span(), shown());
  pressCol('after', 0, 'all');
  assert.equal(span(), shown());
});

test('rendered columns: a table folded both ways has a button of the block for the rows and one for the columns', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  assert.deepEqual(blockAxes('before'), ['row', 'column']);
  assert.deepEqual(blockAxes('after'), ['row', 'column']);
});

test('rendered columns: the button of the rows opens the rows only, and folds them again', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  pressBlock('after', 'row');
  assert.equal(shownRows('after').length, 30);
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.equal(blockButton('after', 'row'), 'fold-block');
  assert.equal(blockButton('after', 'column'), 'open-block');
  pressBlock('after', 'row');
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.equal(blockButton('after', 'row'), 'open-block');
});

test('rendered columns: the button of the columns opens the columns only, and folds them again', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  pressBlock('after', 'column');
  assert.equal(shownHeads('after').length, COLS + 1);
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.equal(blockButton('after', 'column'), 'fold-block');
  assert.equal(blockButton('after', 'row'), 'open-block');
  pressBlock('after', 'column');
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.equal(blockButton('after', 'column'), 'open-block');
});

test('rendered columns: each button of the block follows its own axis when the bands of the table are pressed', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  openAllColumns();
  assert.equal(blockButton('after', 'column'), 'fold-block');
  assert.equal(blockButton('after', 'row'), 'open-block');
  openAllRows();
  assert.equal(blockButton('after', 'row'), 'fold-block');

  tableDiff(wideTable(30), wideTable(30, BIG));
  openAllRows();
  assert.equal(blockButton('after', 'row'), 'fold-block');
  assert.equal(blockButton('after', 'column'), 'open-block');
  openAllColumns();
  assert.equal(blockButton('after', 'column'), 'fold-block');
});

test('rendered columns: the buttons of the block of the before side work on both sides', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  pressBlock('before', 'column');
  assert.equal(shownHeads('after').length, COLS + 1);
  assert.deepEqual(shownRows('after'), aroundFifteen);
  pressBlock('before', 'row');
  assert.equal(shownRows('after').length, 30);
});

test('rendered columns: a table long but not wide folds its rows only, as before', () => {
  tableDiff(wideTable(30, {}, 3), wideTable(30, { '15:2': 'changed' }, 3));
  assert.equal(colBands('after').length, 0);
  assert.deepEqual(blockAxes('after'), ['row']);
  assert.equal(shownRows('after').length, 2 * FOLD_CONTEXT + 1);
  assert.equal(shownHeads('after').length, 4);
});

test('rendered columns: a table wide but short folds its columns only', () => {
  tableDiff(wideTable(MIN_FOLD_UNITS - 1), wideTable(MIN_FOLD_UNITS - 1, { '3:8': 'changed' }));
  assert.equal(rowBars('after').length, 0);
  assert.deepEqual(blockAxes('after'), ['column']);
  assert.deepEqual(shownHeads('after'), aroundEight);
});

// The merged drawing of Unified has one table: its columns fold too.
test('rendered columns: folds the columns of a merged table in the Unified layout', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  button('Unified')?.click();
  const table = root.querySelector('.md-merged table')!;
  const heads = [...table.querySelectorAll('thead th:not([hidden]):not(.md-fold-col)')].map(text);
  assert.deepEqual(heads, aroundEight);
  assert.equal(table.querySelectorAll('thead th.md-fold-col').length, 2);
  assert.equal(table.querySelectorAll('thead th.md-fold-col .md-fold-label').length, 2);
  const body = [...table.querySelectorAll('tbody tr:not([hidden]):not(.md-fold-row)')];
  assert.ok(
    body.every(
      (tr) =>
        [...tr.children].filter((c) => !c.hasAttribute('hidden') && !c.classList.contains('md-fold-col')).length ===
        aroundEight.length,
    ),
  );
});

test('rendered columns: the merged table has a button of the block for each axis, and each opens its own', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  button('Unified')?.click();
  const table = root.querySelector('.md-merged table')!;
  const band = table.querySelector<HTMLElement>('tbody td.md-fold-col [data-action=all]')!;
  band.click();
  assert.ok([...table.querySelectorAll('thead th:not([hidden]):not(.md-fold-col)')].length > aroundEight.length);
  const press = (axis: Axis): void =>
    root.querySelector<HTMLElement>(`.md-merged [data-axis=${axis}][data-action=open-block]`)!.click();
  press('column');
  assert.equal([...table.querySelectorAll('thead th.md-fold-col .md-fold-label')].length, 0);
  assert.equal([...table.querySelectorAll('thead th:not([hidden]):not(.md-fold-col)')].length, COLS + 1);
  assert.ok(table.querySelectorAll('tbody tr.md-fold-row .md-fold-label').length > 0);
  press('row');
  assert.equal(table.querySelectorAll('tbody tr.md-fold-row .md-fold-label').length, 0);
});

test('rendered columns: the band of the merged table is joined in the same way, with its buttons at the foot', () => {
  tableDiff(wideTable(30), wideTable(30, BIG));
  button('Unified')?.click();
  const table = root.querySelector('.md-merged table')!;
  const at = (table.querySelector('thead th.md-fold-col') as HTMLTableCellElement).cellIndex + 1;
  const cells = [
    ...table.querySelectorAll<HTMLTableCellElement>(`tbody tr:not(.md-fold-row) td.md-fold-col:nth-child(${at})`),
  ].filter((cell) => !cell.classList.contains('md-fold-covered'));
  const shown = table.querySelectorAll('tbody tr:not(.md-fold-row):not([hidden])').length;
  assert.equal(
    cells.reduce((sum, cell) => sum + cell.rowSpan, 0),
    shown,
  );
  assert.ok(cells.at(-1)!.querySelector('[data-action=all]'));
  assert.equal(cells.filter((cell) => cell.querySelector('button') !== null).length, 1);
});

// A column that one side alone has changes a cell of every row, but it does not make a row a changed one.
const withColumn = (rows: readonly string[]): string[] =>
  rows.map((line, i) => line.replace(/^\| ([^|]+) \|/, `| $1 | ${i === 0 ? 'new' : i === 1 ? '-' : `n${i}`} |`));
const withoutColumn = (rows: readonly string[]): string[] =>
  rows.map((line) => line.replace(/^(\| [^|]+ \|)[^|]+\|/, '$1'));
const bandedRows = (side: 'before' | 'after'): (string | undefined)[] =>
  [...tableOf(side).querySelectorAll('tbody tr[data-band]')].map((tr) => text(tr.firstElementChild!));
const bandedHeads = (side: 'before' | 'after'): number => tableOf(side).querySelectorAll('thead tr[data-band]').length;

test('rendered columns: an added column does not make every row a changed one, so the rows still fold around an edit', () => {
  tableDiff(wideTable(30), withColumn(wideTable(30, BIG)));
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.deepEqual(shownRows('before'), aroundFifteen);
  assert.deepEqual(bandedRows('after'), ['item-15']);
  assert.deepEqual(bandedRows('before'), ['item-15']);
});

test('rendered columns: a deleted column does not make every row a changed one, so the rows still fold around an edit', () => {
  tableDiff(wideTable(30), withoutColumn(wideTable(30, BIG)));
  assert.deepEqual(shownRows('after'), aroundFifteen);
  assert.deepEqual(bandedRows('before'), ['item-15']);
});

test('rendered columns: the band marks the header row when a column is added, deleted, renamed or moved', () => {
  tableDiff(wideTable(5), withColumn(wideTable(5)));
  assert.deepEqual([bandedHeads('before'), bandedHeads('after')], [0, 1]);
  tableDiff(wideTable(5), withoutColumn(wideTable(5)));
  assert.deepEqual([bandedHeads('before'), bandedHeads('after')], [1, 0]);
  tableDiff(
    wideTable(5),
    wideTable(5).map((line, i) => (i === 0 ? line.replace('c05', 'renamed') : line)),
  );
  assert.deepEqual([bandedHeads('before'), bandedHeads('after')], [1, 1]);
  const moved = wideTable(5).map((line) => line.replace(/\| ([^|]+) \| ([^|]+) \|/, '| $1 | $2 |'));
  const swap = (line: string): string => {
    const cells = line.split('|').slice(1, -1);
    return `|${[cells[0], cells[2], cells[1], ...cells.slice(3)].join('|')}|`;
  };
  tableDiff(moved, moved.map(swap));
  assert.deepEqual([bandedHeads('before'), bandedHeads('after')], [1, 1]);
});

test('rendered columns: a table without a change in its header has no band on it', () => {
  tableDiff(wideTable(5), wideTable(5, CHANGE));
  assert.deepEqual([bandedHeads('before'), bandedHeads('after')], [0, 0]);
});

test('rendered columns: lets the band of a header row reach the edge, as the one of a row does', () => {
  assert.match(RENDERED_CSS, /\.md-banded th \{ position:relative \}/);
});

// A row that one side alone has changes a cell of every column, but it does not make a column a changed one.
const withRow = (rows: readonly string[]): string[] => [
  ...rows.slice(0, 2 + 10),
  `| item-10a | ${Array.from({ length: COLS }, (_, c) => `added-${c + 1}`).join(' | ')} |`,
  ...rows.slice(2 + 10),
];
const withoutRow = (rows: readonly string[]): string[] => rows.filter((line) => !line.startsWith('| item-10 |'));

test('rendered columns: an added row does not make every column a changed one, so the columns still fold around an edit', () => {
  tableDiff(wideTable(30), withRow(wideTable(30, BIG)));
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.deepEqual(shownHeads('before'), aroundEight);
});

test('rendered columns: a deleted row does not make every column a changed one, so the columns still fold around an edit', () => {
  tableDiff(wideTable(30), withoutRow(wideTable(30, BIG)));
  assert.deepEqual(shownHeads('after'), aroundEight);
  assert.deepEqual(shownHeads('before'), aroundEight);
});

test('rendered columns: a table with a column and a row of only one side folds both ways around an edit', () => {
  tableDiff(wideTable(30), withRow(withColumn(wideTable(30, BIG))));
  // the rows around the added one stay too, and those two runs meet
  const expected = Array.from({ length: 9 }, (_, i) => `item-${pad2(9 + i)}`);
  assert.deepEqual(
    shownRows('after').filter((r) => r !== 'item-10a'),
    expected,
  );
  assert.deepEqual(
    shownHeads('after').filter((h) => h !== 'new'),
    // c01 stays too: it is next to the column that only the after side has
    ['name', 'c01', ...heads(8 - context, 8 + context)],
  );
});

test('rendered columns: a table whose rows have different numbers of cells is not folded by column', () => {
  const make = (shortRow: boolean): HTMLElement => {
    const block = document.createElement('div');
    const head = Array.from({ length: 15 }, (_, c) => `<th>c${c}</th>`).join('');
    const cells = (n: number): string => Array.from({ length: n }, (_, c) => `<td>${c}</td>`).join('');
    block.innerHTML = `<table><thead><tr>${head}</tr></thead><tbody><tr>${cells(15)}</tr><tr>${cells(shortRow ? 14 : 15)}</tr></tbody></table>`;
    block.querySelector('td')!.classList.add('md-cell-changed');
    return block;
  };
  const bands = (shortRow: boolean): number => {
    const [before, after] = [make(shortRow), make(shortRow)];
    foldTable(before, after);
    return after.querySelectorAll('.md-fold-col').length;
  };
  assert.ok(bands(false) > 0);
  assert.equal(bands(true), 0);
});
