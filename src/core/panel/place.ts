import { LANES_MIN, PANE_MAX, PANE_MIN } from './prefs';

type Rect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
type Size = { readonly width: number; readonly height: number };
type Point = { readonly left: number; readonly top: number };
type Coords = { readonly x: number; readonly y: number };

const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(n, max));

/** A key moves the splitter; the pane grows when the splitter moves away from it. */
export const stepPane = (ratio: number, key: string, side: 'above' | 'below' = 'below'): number | undefined => {
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return undefined;
  const grows = (key === 'ArrowDown') === (side === 'below');
  return clamp(ratio + (grows ? 0.05 : -0.05), PANE_MIN, PANE_MAX);
};

type PaneDrag = { readonly start: number; readonly moved: number; readonly total: number; readonly minPx: number };

export const dragPane = ({ start, moved, total, minPx }: PaneDrag): number | undefined => {
  return total <= 2 * minPx ? undefined : clamp(start + moved, minPx, total - minPx) / total;
};

/** Room the subject column keeps when the lanes column is widened. */
const SUBJECTS_MIN = 80;

export const columnStep = (key: string): number | undefined => {
  if (key === 'ArrowLeft') return -16;
  return key === 'ArrowRight' ? 16 : undefined;
};

/** Up to this width the graph is shown whole; a wider one starts at it. */
const LANES_AUTO = 120;

type LanesColumn = { readonly width: number; readonly resizable: boolean };

/** A saved width applies only to a graph that can be resized: without a splitter it could not be changed back. */
export const lanesColumn = (graph: number, saved: number | undefined): LanesColumn =>
  graph <= LANES_AUTO
    ? { width: graph, resizable: false }
    : { width: Math.min(saved ?? LANES_AUTO, graph), resizable: true };

type ColumnDrag = { readonly start: number; readonly moved: number; readonly total: number; readonly graph: number };

/** The new width of the lanes column, or `undefined` when there is no room to share. */
export const dragColumn = ({ start, moved, total, graph }: ColumnDrag): number | undefined =>
  total <= LANES_MIN + SUBJECTS_MIN
    ? undefined
    : clamp(start + moved, LANES_MIN, Math.min(total - SUBJECTS_MIN, graph));

export const menuPosition = (anchor: Rect, menu: Size, view: Size): Point => {
  const above = anchor.bottom + menu.height + 4 > view.height;
  return {
    left: Math.max(4, Math.min(anchor.right - menu.width, view.width - menu.width - 4)),
    top: above ? Math.max(4, anchor.top - menu.height - 2) : anchor.bottom + 2,
  };
};

export const pointMenuPosition = (at: Coords, menu: Size, view: Size): Point => {
  const flip = (p: number, len: number, max: number): number => Math.max(4, p + len + 4 > max ? p - len : p);
  return { left: flip(at.x, menu.width, view.width), top: flip(at.y, menu.height, view.height) };
};

export const tipPosition = (anchor: Rect, tip: Size, view: Size): Point => {
  const above = anchor.bottom + 6 + tip.height > view.height;
  return {
    left: Math.max(4, Math.min(anchor.left, view.width - tip.width - 4)),
    top: above ? Math.max(4, anchor.top - 6 - tip.height) : anchor.bottom + 6,
  };
};

/** Orca marks the root of a panel with `light` or `dark`. */
export const themeOfClasses = (classes: readonly string[]): 'dark' | 'light' | undefined =>
  classes.includes('dark') ? 'dark' : classes.includes('light') ? 'light' : undefined;

export const themeOf = (background: string): 'dark' | 'light' | undefined => {
  const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(background);
  if (!m) return undefined;
  const luminance = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
  return luminance < 0.5 ? 'dark' : 'light';
};
