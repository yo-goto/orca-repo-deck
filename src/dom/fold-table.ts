import { alignUnits } from '../core/diff/fold-runs';

import { addFoldTools, foldUnits, type SideView } from './fold-units';

// Folds the unchanged rows of a long table of an edited block, on both sides together.

const bodyRows = (el: Element): readonly HTMLTableRowElement[] =>
  Array.from(el.querySelectorAll('tr')).filter((row) => row.closest('thead') === null);

const hasChange = (row: Element): boolean => row.querySelector('.md-cell-changed') !== null;

const viewOf = (rows: readonly HTMLTableRowElement[]): SideView => ({
  items: rows,
  makeBar: () => {
    const bar = document.createElement('tr');
    const host = bar.insertCell();
    host.colSpan = rows[0]?.cells.length ?? 1;
    return { bar, host };
  },
});

/**
 * Folds the unchanged rows of a table of an edited block, keeping the rows around the changes.
 * Does nothing for a table that is short, has no way to pair its unchanged rows, or has nothing to fold.
 */
export const foldTable = (before: Element, after: Element): void => {
  const [rb, ra] = [bodyRows(before), bodyRows(after)];
  const units = alignUnits({
    before: { count: rb.length, changed: rb.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
    after: { count: ra.length, changed: ra.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
  });
  const folder = units && foldUnits({ units, sides: { before: viewOf(rb), after: viewOf(ra) } });
  if (folder) addFoldTools({ before, after }, [folder]);
};
