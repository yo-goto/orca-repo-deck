import {
  FOLD_STEP,
  alignUnits,
  canStep,
  foldRuns,
  openAll,
  openPiece,
  piecesOf,
  refoldPiece,
  type Piece,
  type Unit,
} from '../core/diff/fold-runs';
import { t } from '../core/i18n/i18n';

// Folds the unchanged rows of a long table of an edited block, on both sides together.

export const FOLD_TABLE_CSS = `
.md-fold-row td { padding:2px 4px; font-size:11px; background:var(--diff-fold-bg); text-align:center }
.md-fold-row button, .md-fold-tools button { font:inherit; font-size:11px; color:inherit; cursor:pointer; opacity:.7;
  border:1px solid var(--diff-line-strong); border-radius:4px; background:none; padding:0 6px }
.md-fold-row button:hover, .md-fold-tools button:hover { opacity:1 }
.md-fold-row .md-fold-label { margin-right:8px }
.md-fold-tools { display:flex; gap:4px; justify-content:flex-end; margin:4px 0 }
`;

const SIDES = ['before', 'after'] as const;
type Side = (typeof SIDES)[number];

const bodyRows = (el: Element): readonly HTMLTableRowElement[] =>
  Array.from(el.querySelectorAll('tr')).filter((row) => row.closest('thead') === null);

const hasChange = (row: Element): boolean => row.querySelector('.md-cell-changed') !== null;

const button = (action: string, text: string, run: () => void): HTMLButtonElement => {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset['action'] = action;
  el.textContent = text;
  el.addEventListener('click', run);
  return el;
};

/**
 * Folds the unchanged rows of a table of an edited block, keeping the rows around the changes.
 * Does nothing for a table that is short, has no way to pair its unchanged rows, or has nothing to fold.
 */
export const foldTable = (before: Element, after: Element): void => {
  const sides = { before: { root: before, rows: bodyRows(before) }, after: { root: after, rows: bodyRows(after) } };
  const units = alignUnits({
    before: {
      count: sides.before.rows.length,
      changed: sides.before.rows.flatMap((r, i) => (hasChange(r) ? [i] : [])),
    },
    after: { count: sides.after.rows.length, changed: sides.after.rows.flatMap((r, i) => (hasChange(r) ? [i] : [])) },
  });
  if (!units) return;
  const first = piecesOf(foldRuns({ count: units.length, changed: units.flatMap((u, i) => (u.changed ? [i] : [])) }));
  if (!first.some((piece) => piece.folded)) return;

  // The pieces are the only state, and both sides are drawn from them.
  // eslint-disable-next-line functional/no-let -- the one state of the block's folds; every press replaces it and draws again
  let pieces: readonly Piece[] = first;
  const press = (next: readonly Piece[]): void => {
    pieces = next;
    draw();
  };

  const rowOf = (side: Side, unit: Unit | undefined): HTMLTableRowElement | undefined => {
    const at = unit?.[side];
    return at === undefined ? undefined : sides[side].rows[at];
  };

  const bar = (side: Side, piece: Piece, index: number): HTMLTableRowElement => {
    const row = document.createElement('tr');
    row.className = 'md-fold-row';
    const cell = row.insertCell();
    cell.colSpan = sides[side].rows[0]?.cells.length ?? 1;
    const label = document.createElement('span');
    label.className = 'md-fold-label';
    const size = piece.end - piece.start;
    if (piece.folded) {
      label.textContent = t('diffFoldRows', { n: size });
      cell.append(label);
      const step = canStep(piece);
      if (step && index < pieces.length - 1)
        cell.append(
          button('up', t('diffFoldUp', { n: FOLD_STEP }), () =>
            press(openPiece(pieces, index, { edge: 'end', step: FOLD_STEP })),
          ),
        );
      if (step && index > 0)
        cell.append(
          button('down', t('diffFoldDown', { n: FOLD_STEP }), () =>
            press(openPiece(pieces, index, { edge: 'start', step: FOLD_STEP })),
          ),
        );
      cell.append(
        button('all', t('diffFoldAll'), () => press(openPiece(pieces, index, { edge: 'all', step: FOLD_STEP }))),
      );
    } else {
      cell.append(button('again', t('diffFoldAgain', { n: size }), () => press(refoldPiece(pieces, index))));
    }
    return row;
  };

  const draw = (): void => {
    for (const side of SIDES) {
      for (const old of sides[side].root.querySelectorAll('tr.md-fold-row')) old.remove();
      for (const [index, piece] of pieces.entries()) {
        const rows = units.slice(piece.start, piece.end).map((unit) => rowOf(side, unit));
        for (const row of rows) if (row) row.hidden = piece.folded;
        const next = pieces[index + 1];
        const foldBelow = next?.folded === true && next.origin === piece.origin;
        if (piece.folded) rows[0]?.before(bar(side, piece, index));
        else if (piece.origin !== undefined && foldBelow) rows.at(-1)?.after(bar(side, piece, index));
        else if (piece.origin !== undefined) rows[0]?.before(bar(side, piece, index));
      }
    }
  };

  const tools = document.createElement('div');
  tools.className = 'md-fold-tools';
  tools.append(
    button('open-block', t('diffBlockOpen'), () => press(openAll(pieces))),
    button('fold-block', t('diffBlockFold'), () => press(first)),
  );
  after.prepend(tools);
  draw();
};
