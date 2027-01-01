import {
  DEFAULT_PANE_ORDER,
  isDefaultPaneOrder,
  isMovablePane,
  movePane,
  paneDropSide,
  shiftPane,
  type MovablePane,
} from '../core/panel/pane-order';
import { PANE_KEYS, type PaneId, type PaneSize } from '../core/panel/panes';

import { type Child, h } from './dom';
import { openPopup } from './menu';
import { saveView, setPaneOrder } from './persist';
import { dispatch, renderNow, S, t } from './state';

export type Pane = {
  readonly id: PaneId;
  readonly size: PaneSize;
  readonly title: string | HTMLElement;
  readonly count?: number | string;
  /** What `count` shrinks to when the header is short of room; the whole stays in the tooltip. */
  readonly countShort?: string;
  /** Stays next to the count, also while the pane is collapsed. */
  readonly aside?: Child;
  /** Buttons at the end of the pane header. */
  readonly actions?: readonly Child[];
  /** Stays above the scrolling content. */
  readonly lead?: () => readonly Node[];
  readonly body: () => Node;
  /** Content with the same key keeps its scroll position across renders. */
  readonly scrollKey: string;
};

const sizeStyle = (size: PaneSize): string => {
  switch (size.type) {
    case 'collapsed':
      return 'flex:none';
    case 'fit':
      return `flex:0 1 auto;max-height:${size.maxShare * 100}%`;
    case 'fill':
      return `flex:${size.weight} 1 0`;
  }
};

const PANE_DRAG_TYPE = 'application/x-repo-deck-pane';

/** The pane being dragged: a drag's data cannot be read until the drop, but the marker is shown on the way. */
let dragging: MovablePane | undefined;

const clearDropMarkers = (): void => {
  for (const el of document.querySelectorAll<HTMLElement>('.pane[data-drop-side]')) delete el.dataset.dropSide;
};

const endPaneDrag = (): void => {
  dragging = undefined;
  clearDropMarkers();
  for (const el of document.querySelectorAll<HTMLElement>('.pane[data-dragging]')) delete el.dataset.dragging;
};

const commitPaneOr = (fallback: HTMLElement): HTMLElement =>
  document.querySelector<HTMLElement>('.pane[data-pane="commit"]') ?? fallback;

const reorderPanes = (order: readonly MovablePane[], focus: MovablePane | undefined): void => {
  if (order === S.paneOrder) return;
  setPaneOrder(order);
  renderNow();
  if (focus !== undefined) document.querySelector<HTMLElement>(`.pane[data-pane="${focus}"] .pane-grip`)?.focus();
};

type ClickPoint = { readonly x: number; readonly y: number };

const openOrderMenu = (id: MovablePane, at: ClickPoint, back: HTMLElement): void => {
  const first = S.paneOrder[0] === id;
  const last = S.paneOrder[S.paneOrder.length - 1] === id;
  const item = (label: string, disabled: boolean, run: () => void): HTMLElement =>
    h(
      'button',
      {
        class: 'menu-item',
        role: 'menuitem',
        disabled,
        onclick: () => {
          close();
          run();
        },
      },
      h('span', { class: 'menu-label' }, label),
    );
  const { close } = openPopup({ ...at, back }, t('paneResetOrder'), [
    item(t('paneMoveUp'), first, () => reorderPanes(shiftPane(S.paneOrder, id, 'up'), id)),
    item(t('paneMoveDown'), last, () => reorderPanes(shiftPane(S.paneOrder, id, 'down'), id)),
    h('div', { class: 'menu-sep' }),
    item(t('paneResetOrder'), isDefaultPaneOrder(S.paneOrder), () => reorderPanes(DEFAULT_PANE_ORDER, id)),
  ]);
};

const viewGrip = (id: MovablePane, head: () => HTMLElement): HTMLElement =>
  h(
    'button',
    {
      class: 'pane-grip',
      'data-key': `pane-grip:${id}`,
      title: t('tipPaneGrip'),
      'aria-label': t('tipPaneGrip'),
      draggable: 'true',
      ondragstart: (ev: DragEvent) => {
        if (!ev.dataTransfer) return;
        endPaneDrag();
        dragging = id;
        ev.dataTransfer.setData(PANE_DRAG_TYPE, id);
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setDragImage(head(), 16, 12);
        head().closest<HTMLElement>('.pane')?.setAttribute('data-dragging', 'true');
      },
      ondragend: endPaneDrag,
      onkeydown: (ev: KeyboardEvent) => {
        if (!ev.altKey || ev.ctrlKey || ev.metaKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return;
        ev.preventDefault();
        reorderPanes(shiftPane(S.paneOrder, id, ev.key === 'ArrowUp' ? 'up' : 'down'), id);
      },
    },
    '⋮⋮',
  );

export const viewPane = ({
  id,
  size,
  title,
  count,
  countShort,
  aside,
  actions = [],
  lead,
  body,
  scrollKey,
}: Pane): HTMLElement => {
  const open = size.type !== 'collapsed';
  const movable = isMovablePane(id) ? id : undefined;
  // The commit pane follows the repo pane, so a move onto it is a move onto the pair.
  const target = id === 'commit' ? 'repo' : movable;
  const el: HTMLElement = h(
    'div',
    {
      class: `pane pane-${id}` + (open ? '' : ' collapsed'),
      style: sizeStyle(size),
      'data-pane': id,
      ...(target !== undefined && {
        ondragover: (ev: DragEvent) => {
          if (dragging === undefined || ev.dataTransfer?.types.includes(PANE_DRAG_TYPE) !== true) return;
          ev.preventDefault();
          ev.dataTransfer.dropEffect = 'move';
          clearDropMarkers();
          const side = paneDropSide(S.paneOrder, dragging, target);
          if (side === undefined) return;
          // Below the pair is below its commit pane, when there is one.
          const marked = side === 'after' && target === 'repo' ? commitPaneOr(el) : el;
          marked.dataset.dropSide = side;
        },
        ondragleave: (ev: DragEvent) => {
          if (ev.relatedTarget instanceof Node && el.contains(ev.relatedTarget)) return;
          clearDropMarkers();
        },
        ondrop: (ev: DragEvent) => {
          const source = ev.dataTransfer?.getData(PANE_DRAG_TYPE);
          const from = S.paneOrder.find((pane) => pane === source);
          if (from === undefined) return;
          ev.preventDefault();
          endPaneDrag();
          reorderPanes(movePane(S.paneOrder, from, target), from);
        },
      }),
    },
    h(
      'div',
      {
        class: 'pane-head',
        ...(movable !== undefined && {
          oncontextmenu: (ev: MouseEvent) => {
            if (ev.target instanceof Element && ev.target.closest('.btn') !== null) return;
            ev.preventDefault();
            const grip = el.querySelector<HTMLElement>('.pane-grip');
            if (grip) openOrderMenu(movable, { x: ev.clientX, y: ev.clientY }, grip);
          },
        }),
      },
      movable !== undefined && viewGrip(movable, () => el.querySelector<HTMLElement>('.pane-head') ?? el),
      id === 'commit' && h('span', { class: 'pane-grip-space', 'aria-hidden': 'true' }),
      h(
        'button',
        {
          class: 'pane-toggle',
          'aria-expanded': String(open),
          onclick: () => {
            dispatch({ type: 'section', key: PANE_KEYS[id], closed: open });
            saveView();
          },
        },
        h('span', { class: 'pane-title' }, title),
        count !== undefined &&
          h(
            'span',
            { class: 'cnt', ...(countShort !== undefined && { 'data-full': String(count), 'data-short': countShort }) },
            String(count),
          ),
        aside,
      ),
      ...actions,
    ),
  );
  if (!open) return el;
  if (lead) el.append(h('div', { class: 'pane-lead' }, ...lead()));
  el.append(h('div', { class: 'pane-body', 'data-scroll': scrollKey }, body()));
  return el;
};
