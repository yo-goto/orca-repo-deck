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

// A band is a header cell, with the label, over a plain cell for each row; the folded rows have theirs too, so that the columns line up.
// The buttons start in the first row, and `joinBands` keeps them in the last cell that shows.
const viewOf = (items: readonly Cells[]): SideView => ({
  items,
  makeBar: () => {
    const rows = items[0]?.length ?? 1;
    const elements = Array.from({ length: rows }, (_, row) => document.createElement(row === 0 ? 'th' : 'td'));
    const [host = document.createElement('th'), tools] = elements;
    return tools ? { elements, host, tools } : { elements, host };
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

const isHidden = (row: Element): boolean => row.hasAttribute('hidden');

/**
 * Joins the cells of each band that the bars of folded rows do not cut: one tall cell for each run of shown rows, with the
 * buttons of the band in the last, at the foot of the band. Call it again after the rows or the columns fold or open.
 */
export const joinBands = (table: Element): void => {
  const head = table.querySelector('thead tr');
  const rows = Array.from(table.querySelectorAll('tbody tr'));
  if (!head) return;
  const runs = rows.reduce<Element[][]>((all, row) => {
    if (isFoldBar(row)) return [...all, []];
    const last = all.at(-1);
    return last ? [...all.slice(0, -1), [...last, row]] : [[row]];
  }, []);
  for (const [c, cell] of Array.from(head.children).entries()) {
    if (!cell.classList.contains('md-fold-col')) continue;
    const at = (row: Element): Element | undefined => row.children[c];
    for (const row of rows.filter((r) => !isFoldBar(r))) {
      at(row)?.classList.remove('md-fold-covered');
      at(row)?.removeAttribute('rowspan');
    }
    const buttons = rows.flatMap((row) => Array.from(at(row)?.querySelectorAll('.md-fold-buttons') ?? []));
    const anchors = runs.flatMap((run) => {
      const shown = run.filter((row) => !isHidden(row));
      const [first, last] = [shown[0], shown.at(-1)];
      for (const row of run) if (row !== first) at(row)?.classList.add('md-fold-covered');
      if (!first || !last) return [];
      at(first)?.setAttribute('rowspan', String(run.indexOf(last) - run.indexOf(first) + 1));
      return [at(first)];
    });
    anchors.at(-1)?.append(...buttons);
  }
};
