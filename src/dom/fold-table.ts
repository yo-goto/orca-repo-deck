import { alignUnits } from '../core/diff/fold-runs';

import { foldColumns, joinBands } from './fold-columns';
import { addFoldTools, foldUnits, type SideView } from './fold-units';
import { hasChange } from './unified-merge';

// Folds the unchanged rows and columns of a long or wide table of an edited block, on both sides together.

const bodyRows = (el: Element): readonly HTMLTableRowElement[] =>
  Array.from(el.querySelectorAll('tr')).filter((row) => row.closest('thead') === null);

// A bar is as wide as the cells that show, which the folds of the columns change.
const shownCells = (row: HTMLTableRowElement | undefined): number =>
  Math.max(1, (row ? Array.from(row.cells) : []).filter((cell) => !cell.hasAttribute('hidden')).length);

const viewOf = (rows: readonly HTMLTableRowElement[]): SideView => ({
  items: rows.map((row) => [row]),
  makeBar: () => {
    const bar = document.createElement('tr');
    const host = bar.insertCell();
    host.colSpan = shownCells(rows[0]);
    return { elements: [bar], host };
  },
});

/**
 * Folds the unchanged rows and the unchanged columns of a table of an edited block, keeping those around the changes.
 * Does nothing for a table that is small, has no way to pair its unchanged rows or columns, or has nothing to fold.
 */
export const foldTable = (before: Element, after: Element): void => {
  const [rb, ra] = [bodyRows(before), bodyRows(after)];
  const units = alignUnits({
    before: { count: rb.length, changed: rb.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
    after: { count: ra.length, changed: ra.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
  });
  // The columns first: their bands are cells of the rows, and the bars of the rows are drawn around them.
  const columns = foldColumns(before, after);
  const rows = units && foldUnits({ units, sides: { before: viewOf(rb), after: viewOf(ra) } });
  const tables = [before, after].flatMap((el) => el.querySelector('table') ?? []);
  const join = (): void => {
    for (const table of tables) joinBands(table);
  };
  if (columns) {
    columns.onChange(() => {
      rows?.refresh();
      join();
    });
    rows?.onChange(join);
    join();
  }
  addFoldTools(
    [before, after],
    [rows, columns].flatMap((folder) => folder ?? []),
  );
};
