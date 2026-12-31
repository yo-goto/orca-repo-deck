import {
  COLUMN_LIMITS,
  ROW_LIMITS,
  canStep,
  foldRuns,
  openAll,
  openPiece,
  piecesOf,
  refoldPiece,
  type FoldLimits,
  type Piece,
  type Unit,
} from '../core/diff/fold-runs';
import { t, type Key } from '../core/i18n/i18n';

// Folds the unchanged units (rows or columns of a table, items of a list) of an edited block, on both sides together.

export const FOLD_CSS = `
.md-fold-row td, li.md-fold-row, th.md-fold-col, td.md-fold-col { padding:2px 4px; font-size:11px; background:var(--diff-fold-bg) }
th.md-fold-col, td.md-fold-col { width:56px; text-align:center; vertical-align:middle }
td.md-fold-col { padding:0 }
.md-fold-col .md-fold-line { flex-direction:column; justify-content:center; gap:3px }
.md-fold-col .md-fold-label { flex-direction:column; margin:0; padding:0 }
.md-fold-col .md-fold-word { display:none }
.md-fold-row td { width:0; min-width:100% }
tr[hidden] { display:table-row; visibility:collapse }
li.md-fold-row { list-style:none; margin:2px 0 2px -1.2em }
.md-fold-row button, .md-fold-col button, .md-fold-tools button { font:inherit; font-size:11px; color:inherit; cursor:pointer; display:inline-flex; align-items:center; gap:3px;
  border:0; border-radius:4px; background:color-mix(in srgb, currentColor 16%, transparent); padding:0 6px }
.md-fold-row button:hover, .md-fold-col button:hover, .md-fold-tools button:hover { background:color-mix(in srgb, currentColor 28%, transparent) }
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
  /** Draws the bars again, for what changed around the folds (the number of cells of a row). */
  readonly refresh: () => void;
  readonly isFolded: () => boolean;
  /** Calls `listener` after every change of the folds. */
  readonly onChange: (listener: () => void) => void;
};

/** The elements of one unit: a row or an item, or the cells of a column. */
export type Cells = readonly HTMLElement[];

/** A bar: one element for each of the elements of an item, and the one the label and the buttons go into (the bar itself, or a cell of it). */
export type Bar = {
  readonly elements: readonly HTMLElement[];
  readonly host: HTMLElement;
};

export type SideView = {
  /** The item of each unit of the side, by index. */
  readonly items: readonly Cells[];
  readonly makeBar: () => Bar;
};

/** What the units are: they fold the same way, and go by different words. */
export type Axis = 'row' | 'column';

type Folding = {
  readonly units: readonly Unit[];
  readonly sides: Readonly<Record<Side, SideView>>;
  /** `row` unless the units are the columns of a table. */
  readonly axis?: Axis;
  /** Indexes into `units` of the ones that stay shown whether or not they changed. */
  readonly pinned?: readonly number[];
};

type Direction = {
  /** The action of the button, and the side the fold line moves to. */
  readonly action: string;
  readonly text: Key;
  readonly tip: Key;
  readonly again: Key;
  readonly icon: readonly string[];
};

type Vocabulary = {
  readonly limits: FoldLimits;
  readonly cls: string;
  readonly label: Key;
  /** The button that opens from the end of the run, toward the start; and the one that opens from the start. */
  readonly back: Direction;
  readonly forward: Direction;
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
  foldLeft: ['M9.5 2.5v7', 'M6.5 3.5L4 6l2.5 2.5'],
  foldRight: ['M2.5 2.5v7', 'M5.5 3.5L8 6 5.5 8.5'],
} as const;

const VOCABULARY: Readonly<Record<Axis, Vocabulary>> = {
  row: {
    limits: ROW_LIMITS,
    cls: 'md-fold-row',
    label: 'diffFoldRows',
    back: { action: 'up', text: 'diffFoldUp', tip: 'diffFoldUpTip', again: 'diffFoldAgainUp', icon: ICONS.foldUp },
    forward: {
      action: 'down',
      text: 'diffFoldDown',
      tip: 'diffFoldDownTip',
      again: 'diffFoldAgainDown',
      icon: ICONS.foldDown,
    },
  },
  column: {
    limits: COLUMN_LIMITS,
    cls: 'md-fold-col',
    label: 'diffFoldColumns',
    back: {
      action: 'left',
      text: 'diffFoldLeft',
      tip: 'diffFoldLeftTip',
      again: 'diffFoldAgainLeft',
      icon: ICONS.foldLeft,
    },
    forward: {
      action: 'right',
      text: 'diffFoldRight',
      tip: 'diffFoldRightTip',
      again: 'diffFoldAgainRight',
      icon: ICONS.foldRight,
    },
  },
};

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
export const foldUnits = ({ units, sides, axis = 'row', pinned = [] }: Folding): Folder | undefined => {
  const { limits, cls, label: labelKey, back, forward } = VOCABULARY[axis];
  const first = piecesOf(
    foldRuns({ count: units.length, changed: units.flatMap((u, i) => (u.changed ? [i] : [])), pinned, limits }),
  );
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

  // A neighbour of only pinned units is not a place to open toward: what opens there is far from every change
  const pinnedSet = new Set(pinned);
  const worthOpeningToward = (neighbour: Piece | undefined): boolean =>
    neighbour !== undefined &&
    Array.from({ length: neighbour.end - neighbour.start }, (_, i) => neighbour.start + i).some(
      (unit) => !pinnedSet.has(unit),
    );

  const bar = (side: Side, piece: Piece, index: number): readonly HTMLElement[] => {
    const foldBelow = foldBelowOf(index);
    const { elements, host } = sides[side].makeBar();
    for (const el of elements) el.classList.add(cls);
    const size = piece.end - piece.start;
    const line = document.createElement('span');
    line.className = 'md-fold-line';
    host.append(line);
    if (!piece.folded) {
      const [toward, direction] = foldBelow ? ([back.action, back] as const) : ([forward.action, forward] as const);
      const again = button({
        action: 'again',
        content: [icon(direction.icon), String(size)],
        run: () => press(refoldPiece(pieces, index)),
        tip: t(direction.again, { n: size }),
      });
      again.dataset['toward'] = toward;
      line.append(again);
      return elements;
    }
    const text = t(labelKey, { n: size });
    const label = document.createElement('span');
    label.className = 'md-fold-label';
    label.title = text;
    label.setAttribute('aria-label', text);
    label.append(icon(ICONS.folded), span('md-fold-count', String(size)), span('md-fold-word', t('diffFoldWord')));
    line.append(label);
    const step = canStep(piece, limits);
    if (step && index < pieces.length - 1 && worthOpeningToward(pieces[index + 1]))
      line.append(
        button({
          action: back.action,
          content: [t(back.text, { n: limits.step })],
          run: () => press(openPiece(pieces, index, { edge: 'end', step: limits.step, minRun: limits.minRun })),
          tip: t(back.tip, { n: limits.step }),
        }),
      );
    if (step && index > 0 && worthOpeningToward(pieces[index - 1]))
      line.append(
        button({
          action: forward.action,
          content: [t(forward.text, { n: limits.step })],
          run: () => press(openPiece(pieces, index, { edge: 'start', step: limits.step, minRun: limits.minRun })),
          tip: t(forward.tip, { n: limits.step }),
        }),
      );
    line.append(
      button({
        action: 'all',
        content: [t('diffFoldAll')],
        run: () => press(openPiece(pieces, index, { edge: 'all', step: limits.step, minRun: limits.minRun })),
      }),
    );
    return elements;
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
        for (const item of items) for (const el of item) el.hidden = piece.folded;
        const foldBelow = foldBelowOf(index);
        const place = (where: 'before' | 'after', anchor: Cells | undefined): void => {
          if (!anchor) return;
          const elements = bar(side, piece, index);
          bars[side].push(...elements);
          for (const [k, el] of elements.entries()) anchor[k]?.[where](el);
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
    refresh: draw,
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
