import { columnStep, dragColumn, dragPane, stepPane } from '../core/panel/place';

import { h } from './dom';
import { setLanesWidth, setPaneShare } from './persist';
import { t, S, dispatchQuietly } from './state';

const MIN_PANE = 80;

type Splitter = {
  /** The share it moves: that of `pane`. */
  readonly pref: 'reposR' | 'bookmarksR' | 'paneR';
  readonly pane: HTMLElement;
  /** Where the splitter sits against `pane`. */
  readonly placement: 'above' | 'below';
  /** Height the share is taken of. */
  readonly total: () => number;
  /** Applies the current share to the panes. */
  readonly resize: () => void;
};

/** Draggable boundary between two panes; saves on release. */
export const splitter = ({ pref, pane, placement, total, resize }: Splitter): HTMLElement => {
  const bar = h('div', {
    class: 'vsplit',
    'aria-label': t('tipSplitter'),
    role: 'separator',
    'aria-orientation': 'horizontal',
    tabindex: 0,
  });
  bar.addEventListener('keydown', (ev) => {
    const next = stepPane(S[pref], ev.key, placement);
    if (next === undefined) return;
    ev.preventDefault();
    setPaneShare(pref, next);
    resize();
  });
  bar.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    bar.setPointerCapture(ev.pointerId);
    const y0 = ev.clientY;
    const start = pane.offsetHeight;
    const direction = placement === 'below' ? 1 : -1;
    const height = total();
    if (dragPane({ start, moved: 0, total: height, minPx: MIN_PANE }) === undefined) return;
    const move = (e: PointerEvent) => {
      const next = dragPane({ start, moved: (e.clientY - y0) * direction, total: height, minPx: MIN_PANE });
      if (next === undefined) return;
      dispatchQuietly({ type: 'pref', values: { [pref]: next } });
      resize();
    };
    const end = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      setPaneShare(pref, S[pref]);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  });
  return bar;
};

/** Draggable boundary between the lanes column and the subject column; saves on release. */
export const columnSplitter = (lanes: HTMLElement, graph: number): HTMLElement => {
  const bar = h('div', {
    class: 'gsplit',
    'aria-label': t('tipColumnSplitter'),
    role: 'separator',
    'aria-orientation': 'vertical',
    'data-key': 'graph-splitter',
    tabindex: 0,
  });
  const total = (): number => bar.parentElement?.clientWidth ?? 0;
  const resize = (width: number): void => {
    lanes.style.width = `${width}px`;
    dispatchQuietly({ type: 'pref', values: { graphLanesW: width } });
  };
  bar.addEventListener('keydown', (ev) => {
    const moved = columnStep(ev.key);
    if (moved === undefined) return;
    ev.preventDefault();
    const next = dragColumn({ start: lanes.offsetWidth, moved, total: total(), graph });
    if (next === undefined) return;
    resize(next);
    setLanesWidth(next);
  });
  bar.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    bar.setPointerCapture(ev.pointerId);
    const x0 = ev.clientX;
    const start = lanes.offsetWidth;
    const width = total();
    let dragged: number | undefined;
    const move = (e: PointerEvent) => {
      const next = dragColumn({ start, moved: e.clientX - x0, total: width, graph });
      if (next === undefined) return;
      dragged = next;
      resize(next);
    };
    const end = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      // A press without a move leaves the width to the graph.
      if (dragged !== undefined) setLanesWidth(dragged);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  });
  return bar;
};
