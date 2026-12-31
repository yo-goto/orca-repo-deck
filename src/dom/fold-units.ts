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
.md-fold-row button, .md-fold-tools button { font:inherit; font-size:11px; color:inherit; cursor:pointer; display:inline-flex; align-items:center; gap:3px;
  border:0; border-radius:4px; background:color-mix(in srgb, currentColor 16%, transparent); padding:0 6px }
.md-fold-row button:hover, .md-fold-tools button:hover { background:color-mix(in srgb, currentColor 28%, transparent) }
.md-fold-line { display:flex; justify-content:flex-end; align-items:center; gap:4px; white-space:nowrap; container-type:inline-size }
.md-fold-row .md-fold-label { display:inline-flex; align-items:center; gap:3px; margin-right:auto; padding-right:8px }
@container (max-width: 190px) { .md-fold-word { display:none } }
.md-fold-tools { display:flex; justify-content:flex-end; margin:4px 0 }
`;

export const SIDES = ['before', 'after'] as const;
export type Side = (typeof SIDES)[number];

/** What a block can do to all of its folds at once, and what it tells about them. */
export type Folder = {
  readonly openAll: () => void;
  readonly foldAll: () => void;
  readonly isFolded: () => boolean;
  /** Calls `listener` after every change of the folds. */
  readonly onChange: (listener: () => void) => void;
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

const SVG_NS = 'http://www.w3.org/2000/svg';

const icon = (paths: readonly string[]): SVGElement => {
  const svg = document.createElementNS(SVG_NS, 'svg');
  for (const [name, value] of Object.entries({
    width: '12',
    height: '12',
    viewBox: '0 0 12 12',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.3',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  }))
    svg.setAttribute(name, value);
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
};

const ICONS = {
  // A folded line: the lines above and below with a gap between
  folded: ['M2 2h8', 'M2 10h8', 'M2 6h1.5', 'M5.2 6h1.6', 'M8.5 6H10'],
  openBlock: ['M3 2.5l3 3 3-3', 'M3 6.5l3 3 3-3'],
  foldBlock: ['M3 5.5l3-3 3 3', 'M3 9.5l3-3 3 3'],
  // The chevron points where the fold line moves; the line stays on the side of the fold
  foldUp: ['M2.5 9.5h7', 'M3.5 6.5L6 4l2.5 2.5'],
  foldDown: ['M2.5 2.5h7', 'M3.5 5.5L6 8l2.5-2.5'],
} as const;

type ButtonSpec = {
  readonly action: string;
  readonly content: readonly (string | SVGElement)[];
  readonly run: () => void;
  /** What the button does in words, for the tooltip and a screen reader. */
  readonly tip?: string;
};

const button = ({ action, content, run, tip }: ButtonSpec): HTMLButtonElement => {
  const el = document.createElement('button');
  el.type = 'button';
  el.dataset['action'] = action;
  el.append(...content);
  if (tip !== undefined) {
    el.title = tip;
    el.setAttribute('aria-label', tip);
  }
  el.addEventListener('click', run);
  return el;
};

const span = (className: string, text: string): HTMLSpanElement => {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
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
  const listeners: (() => void)[] = [];
  const press = (next: readonly Piece[]): void => {
    pieces = next;
    draw();
    for (const listener of listeners) listener();
  };

  // Whether the run that piece `index` was opened from still has a fold right below it
  const foldBelowOf = (index: number): boolean => {
    const [piece, next] = [pieces[index], pieces[index + 1]];
    return next?.folded === true && next.origin === piece?.origin;
  };

  const bar = (side: Side, piece: Piece, index: number): HTMLElement => {
    const foldBelow = foldBelowOf(index);
    const { bar: el, host } = sides[side].makeBar();
    el.classList.add('md-fold-row');
    const size = piece.end - piece.start;
    const line = document.createElement('span');
    line.className = 'md-fold-line';
    host.append(line);
    if (!piece.folded) {
      const toward = foldBelow ? 'up' : 'down';
      const again = button({
        action: 'again',
        content: [icon(toward === 'up' ? ICONS.foldUp : ICONS.foldDown), String(size)],
        run: () => press(refoldPiece(pieces, index)),
        tip: t(toward === 'up' ? 'diffFoldAgainUp' : 'diffFoldAgainDown', { n: size }),
      });
      again.dataset['toward'] = toward;
      line.append(again);
      return el;
    }
    const label = document.createElement('span');
    label.className = 'md-fold-label';
    label.title = t('diffFoldRows', { n: size });
    label.setAttribute('aria-label', label.title);
    label.append(icon(ICONS.folded), span('md-fold-count', String(size)), span('md-fold-word', t('diffFoldWord')));
    line.append(label);
    const step = canStep(piece);
    if (step && index < pieces.length - 1)
      line.append(
        button({
          action: 'up',
          content: [t('diffFoldUp', { n: FOLD_STEP })],
          run: () => press(openPiece(pieces, index, { edge: 'end', step: FOLD_STEP })),
          tip: t('diffFoldUpTip', { n: FOLD_STEP }),
        }),
      );
    if (step && index > 0)
      line.append(
        button({
          action: 'down',
          content: [t('diffFoldDown', { n: FOLD_STEP })],
          run: () => press(openPiece(pieces, index, { edge: 'start', step: FOLD_STEP })),
          tip: t('diffFoldDownTip', { n: FOLD_STEP }),
        }),
      );
    line.append(
      button({
        action: 'all',
        content: [t('diffFoldAll')],
        run: () => press(openPiece(pieces, index, { edge: 'all', step: FOLD_STEP })),
      }),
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
        const foldBelow = foldBelowOf(index);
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
  return {
    openAll: () => press(openAll(pieces)),
    foldAll: () => press(first),
    isFolded: () => pieces.some((piece) => piece.folded),
    onChange: (listener) => {
      listeners.push(listener);
    },
  };
};

/**
 * One button above each cell of the block (each side of an edited block, or its one merged drawing) that opens
 * all the folds of the block while any remains folded, and folds them all again once none does.
 */
export const addFoldTools = (cells: readonly Element[], folders: readonly Folder[]): void => {
  if (folders.length === 0) return;
  const holders = cells.map((cell) => {
    const tools = document.createElement('div');
    tools.className = 'md-fold-tools';
    cell.prepend(tools);
    return tools;
  });
  const draw = (): void => {
    const open = folders.some((folder) => folder.isFolded());
    for (const tools of holders)
      tools.replaceChildren(
        open
          ? button({
              action: 'open-block',
              content: [icon(ICONS.openBlock)],
              run: () => {
                for (const folder of folders) folder.openAll();
              },
              tip: t('diffBlockOpen'),
            })
          : button({
              action: 'fold-block',
              content: [icon(ICONS.foldBlock)],
              run: () => {
                for (const folder of folders) folder.foldAll();
              },
              tip: t('diffBlockFold'),
            }),
      );
  };
  for (const folder of folders) folder.onChange(draw);
  draw();
};
