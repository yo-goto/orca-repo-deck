import { alignUnits, type Unit } from '../core/diff/fold-runs';

import { foldUnits, type Folder, type Cells, type SideView } from './fold-units';

// Folds the unchanged columns of a wide table, on both sides together. The first column stays: it says which row a cell is of.

const isFoldBar = (row: Element): boolean => row.classList.contains('md-fold-row');

/** The cells of each column, header first; `undefined` for a table whose rows do not all have as many cells as its header. */
export const columnCells = (table: Element): readonly Cells[] | undefined => {
  const head = table.querySelector('thead tr');
  if (!head) return undefined;
  const rows = [head, ...Array.from(table.querySelectorAll('tbody tr')).filter((row) => !isFoldBar(row))];
  const width = head.children.length;
  if (rows.some((row) => row.children.length !== width)) return undefined;
  return Array.from({ length: width }, (_, c) =>
    rows.flatMap((row) => {
      const cell = row.children[c];
      return cell instanceof HTMLElement ? [cell] : [];
    }),
  );
};

// A cell of a row that one side alone has is no change of its column.
const changedColumns = (items: readonly Cells[]): readonly number[] =>
  items.flatMap((cells, c) =>
    cells.some((cell) => cell.classList.contains('md-cell-changed') && !cell.classList.contains('md-cell-row'))
      ? [c]
      : [],
  );

// A band is a header cell, with the buttons, over a plain cell for each row; the folded rows have theirs too, so that the columns line up.
const viewOf = (items: readonly Cells[]): SideView => ({
  items,
  makeBar: () => {
    const rows = items[0]?.length ?? 1;
    const elements = Array.from({ length: rows }, (_, row) => document.createElement(row === 0 ? 'th' : 'td'));
    return { elements, host: elements[0] ?? document.createElement('th') };
  },
});

const pinnedOf = (units: readonly Unit[]): readonly number[] =>
  units.flatMap((unit, i) => (unit.before === 0 || unit.after === 0 ? [i] : []));

/**
 * Folds the unchanged columns of the tables of an edited block, keeping the columns around the changes and the first one.
 * Call it before the rows fold: their bars are as wide as the cells that show.
 */
export const foldColumns = (before: Element, after: Element): Folder | undefined => {
  const [tb, ta] = [before.querySelector('table'), after.querySelector('table')];
  const [ib, ia] = [tb && columnCells(tb), ta && columnCells(ta)];
  if (!ib || !ia) return undefined;
  const units = alignUnits({
    before: { count: ib.length, changed: changedColumns(ib) },
    after: { count: ia.length, changed: changedColumns(ia) },
  });
  return (
    units &&
    foldUnits({ units, axis: 'column', pinned: pinnedOf(units), sides: { before: viewOf(ib), after: viewOf(ia) } })
  );
};

/** Folds the unchanged columns of the one table of the merged drawing. */
export const foldMergedColumns = (table: Element): Folder | undefined => {
  const items = columnCells(table);
  if (!items) return undefined;
  const changed = new Set(changedColumns(items));
  const units = items.map((_, i): Unit => ({ before: undefined, after: i, changed: changed.has(i) }));
  return foldUnits({
    units,
    axis: 'column',
    pinned: [0],
    sides: { before: { items: [], makeBar: viewOf([]).makeBar }, after: viewOf(items) },
  });
};
