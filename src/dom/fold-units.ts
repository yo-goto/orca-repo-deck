import {
  FOLD_STEP,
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

// Folds the unchanged units (rows of a table, items of a list) of an edited block, on both sides together.

export const FOLD_CSS = `
.md-fold-row td, li.md-fold-row { padding:2px 4px; font-size:11px; background:var(--diff-fold-bg) }
.md-fold-row td { width:0; min-width:100% }
tr[hidden] { display:table-row; visibility:collapse }
li.md-fold-row { list-style:none; margin:2px 0 2px -1.2em }
.md-fold-row button, .md-fold-tools button { font:inherit; font-size:11px; color:inherit; cursor:pointer;
  border:0; border-radius:4px; background:color-mix(in srgb, currentColor 16%, transparent); padding:0 6px }
.md-fold-row button:hover, .md-fold-tools button:hover { background:color-mix(in srgb, currentColor 28%, transparent) }
.md-fold-line { display:flex; justify-content:flex-end; align-items:center; gap:4px; white-space:nowrap }
.md-fold-row .md-fold-label { margin-right:auto; padding-right:8px }
.md-fold-tools { display:flex; gap:4px; justify-content:flex-end; margin:4px 0 }
`;

export const SIDES = ['before', 'after'] as const;
export type Side = (typeof SIDES)[number];

/** What a block can do to all of its folds at once. */
export type Folder = {
  readonly openAll: () => void;
  readonly foldAll: () => void;
};

/** A bar, and the element the label and the buttons go into (the bar itself, or a cell of it). */
export type Bar = {
  readonly bar: HTMLElement;
  readonly host: HTMLElement;
};

export type SideView = {
  /** The element of each unit of the side, by index. */
  readonly items: readonly HTMLElement[];
  readonly makeBar: () => Bar;
};

type Folding = {
  readonly units: readonly Unit[];
  readonly sides: Readonly<Record<Side, SideView>>;
};

const button = (action: string, text: string, run: () => void): HTMLButtonElement => {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset['action'] = action;
  el.textContent = text;
  el.addEventListener('click', run);
  return el;
};

/** Folds the units around the changes; `undefined` when there is nothing to fold. */
export const foldUnits = ({ units, sides }: Folding): Folder | undefined => {
  const first = piecesOf(foldRuns({ count: units.length, changed: units.flatMap((u, i) => (u.changed ? [i] : [])) }));
  if (!first.some((piece) => piece.folded)) return undefined;

  // The pieces are the only state, and both sides are drawn from them.
  // eslint-disable-next-line functional/no-let -- the one state of these folds; every press replaces it and draws again
  let pieces: readonly Piece[] = first;
  const bars: Record<Side, HTMLElement[]> = { before: [], after: [] };
  const press = (next: readonly Piece[]): void => {
    pieces = next;
    draw();
  };

  const bar = (side: Side, piece: Piece, index: number): HTMLElement => {
    const { bar: el, host } = sides[side].makeBar();
    el.classList.add('md-fold-row');
    const size = piece.end - piece.start;
    const line = document.createElement('span');
    line.className = 'md-fold-line';
    host.append(line);
    if (!piece.folded) {
      line.append(button('again', t('diffFoldAgain', { n: size }), () => press(refoldPiece(pieces, index))));
      return el;
    }
    const label = document.createElement('span');
    label.className = 'md-fold-label';
    label.textContent = t('diffFoldRows', { n: size });
    line.append(label);
    const step = canStep(piece);
    if (step && index < pieces.length - 1)
      line.append(
        button('up', t('diffFoldUp', { n: FOLD_STEP }), () =>
          press(openPiece(pieces, index, { edge: 'end', step: FOLD_STEP })),
        ),
      );
    if (step && index > 0)
      line.append(
        button('down', t('diffFoldDown', { n: FOLD_STEP }), () =>
          press(openPiece(pieces, index, { edge: 'start', step: FOLD_STEP })),
        ),
      );
    line.append(
      button('all', t('diffFoldAll'), () => press(openPiece(pieces, index, { edge: 'all', step: FOLD_STEP }))),
    );
    return el;
  };

  const draw = (): void => {
    for (const side of SIDES) {
      for (const old of bars[side]) old.remove();
      bars[side] = [];
      for (const [index, piece] of pieces.entries()) {
        const items = units.slice(piece.start, piece.end).flatMap((unit) => {
          const at = unit[side];
          const item = at === undefined ? undefined : sides[side].items[at];
          return item ? [item] : [];
        });
        for (const item of items) item.hidden = piece.folded;
        const next = pieces[index + 1];
        const foldBelow = next?.folded === true && next.origin === piece.origin;
        const place = (where: 'before' | 'after', anchor: HTMLElement | undefined): void => {
          if (!anchor) return;
          const el = bar(side, piece, index);
          bars[side].push(el);
          anchor[where](el);
        };
        if (piece.folded || (piece.origin !== undefined && !foldBelow)) place('before', items[0]);
        else if (piece.origin !== undefined) place('after', items.at(-1));
      }
    }
  };

  draw();
  return { openAll: () => press(openAll(pieces)), foldAll: () => press(first) };
};

/** The buttons that open and fold all the folds of a block, above its after side. */
export const addFoldTools = (cell: Element, folders: readonly Folder[]): void => {
  if (folders.length === 0) return;
  const tools = document.createElement('div');
  tools.className = 'md-fold-tools';
  tools.append(
    button('open-block', t('diffBlockOpen'), () => {
      for (const folder of folders) folder.openAll();
    }),
    button('fold-block', t('diffBlockFold'), () => {
      for (const folder of folders) folder.foldAll();
    }),
  );
  cell.prepend(tools);
};
