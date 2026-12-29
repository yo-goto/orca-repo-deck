// The swipe mode of the enlarged view: the After picture over the Before one, cut at a line the reader drags.
import {
  SWIPE_MAX,
  SWIPE_MIN,
  SWIPE_START,
  SWIPE_STEP,
  SWIPE_STEP_LARGE,
  clipOf,
  layoutOf,
  nudge,
  positionAt,
  tagsShown,
  type PictureSize,
  type SwipeOrientation,
} from '../core/diff/zoom-swipe';
import { t } from '../core/i18n/i18n';

export const SWIPE_CSS = `
.zoom-swipe { --ratio:1.5; --natural:0px; --fit:min(100cqw, 100cqh * var(--ratio)); --at:0;
  position:relative; flex:none; width:var(--fit); aspect-ratio:var(--ratio); margin:auto; overflow:hidden; cursor:zoom-in }
.zoom-swipe[hidden] { display:none }
.zoom-swipe[aria-pressed=true] { width:max(var(--natural), 2 * var(--fit)); cursor:zoom-out }
.zoom-swipe-layer { position:absolute; inset:0; background:var(--orca-background) }
.zoom-swipe-layer > * { display:block; width:calc(var(--share, 1) * 100%) !important; max-width:none !important; height:auto !important }
.zoom-swipe-layer > img { background:repeating-conic-gradient(var(--diff-blank-bg) 0 25%, transparent 0 50%) 0 0 / 16px 16px }
.zoom-swipe-handle { position:absolute; touch-action:none; cursor:ew-resize }
.zoom-swipe-handle::before { content:''; position:absolute; background:var(--orca-foreground);
  box-shadow:0 0 0 1px var(--orca-background) }
.zoom-swipe-knob { position:absolute; left:50%; top:50%; width:26px; height:26px; margin:-13px 0 0 -13px; border-radius:50%;
  display:grid; place-items:center; font-size:13px; line-height:1; cursor:pointer;
  color:var(--orca-background); background:var(--orca-foreground); border:2px solid var(--orca-background) }
.zoom-swipe[data-orientation=horizontal] .zoom-swipe-knob::before { content:'\\2194' }
.zoom-swipe[data-orientation=vertical] .zoom-swipe-knob::before { content:'\\2195' }
.zoom-swipe-tag { position:absolute; top:6px; left:6px; font-size:10px; padding:1px 6px; border-radius:9px; pointer-events:none;
  color:var(--orca-foreground); background:var(--orca-background); border:1px solid var(--diff-line-strong) }
.zoom-swipe-tag { transition:opacity .12s }
.zoom-swipe-tag.gone { opacity:0 }
.zoom-swipe-tag.after { left:auto; right:6px }
.zoom-swipe[data-orientation=vertical] .zoom-swipe-tag.after { top:auto; right:auto; left:6px; bottom:6px }
.zoom-swipe-handle:focus-visible { outline:2px solid var(--orca-foreground); outline-offset:-2px }
.zoom-swipe[data-orientation=horizontal] .zoom-swipe-handle { top:0; bottom:0; left:calc(var(--at) * 1%); width:24px; margin-left:-12px }
.zoom-swipe[data-orientation=horizontal] .zoom-swipe-handle::before { top:0; bottom:0; left:11px; width:2px }
.zoom-swipe[data-orientation=vertical] .zoom-swipe-handle { left:0; right:0; top:calc(var(--at) * 1%); height:24px; margin-top:-12px; cursor:ns-resize }
.zoom-swipe[data-orientation=vertical] .zoom-swipe-handle::before { left:0; right:0; top:11px; height:2px }
`;

type SwipeSide = {
  readonly copy: Element;
  readonly size: PictureSize;
};

export type SwipeSides = {
  readonly before: SwipeSide;
  readonly after: SwipeSide;
};

export type Swipe = {
  readonly element: HTMLElement;
  readonly draw: (sides: SwipeSides) => void;
  /** True right after a drag ended, while the click that follows it must not count. */
  readonly justDragged: () => boolean;
  /** Fits the labels to the line again, after the box changed its size. */
  readonly refresh: () => void;
};

const layer = (side: 'before' | 'after'): HTMLElement => {
  const el = document.createElement('div');
  el.className = `zoom-swipe-layer ${side}`;
  return el;
};

const tag = (side: 'before' | 'after'): HTMLElement => {
  const el = document.createElement('span');
  el.className = `zoom-swipe-tag ${side}`;
  el.textContent = t(side === 'before' ? 'diffImageBefore' : 'diffImageAfter');
  return el;
};

const KEY_STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -SWIPE_STEP,
  ArrowUp: -SWIPE_STEP,
  ArrowRight: SWIPE_STEP,
  ArrowDown: SWIPE_STEP,
};

export const createSwipe = (): Swipe => {
  let orientation: SwipeOrientation = 'horizontal';
  let position = SWIPE_START;
  let moved = false;
  let onKnob = false;
  let dragging = false;
  let settling = false;

  const element = document.createElement('div');
  element.className = 'zoom-swipe';
  element.hidden = true;
  element.setAttribute('aria-pressed', 'false');
  const before = layer('before');
  const after = layer('after');
  const handle = document.createElement('div');
  handle.className = 'zoom-swipe-handle';
  handle.tabIndex = 0;
  handle.setAttribute('role', 'slider');
  handle.setAttribute('aria-label', t('zoomSwipeLine'));
  handle.setAttribute('aria-valuemin', String(SWIPE_MIN));
  handle.setAttribute('aria-valuemax', String(SWIPE_MAX));
  const knob = document.createElement('div');
  knob.className = 'zoom-swipe-knob';
  knob.title = t('zoomSwipeTurn');
  knob.setAttribute('aria-hidden', 'true');
  handle.append(knob);
  const tags = { before: tag('before'), after: tag('after') };
  element.append(before, after, tags.before, tags.after, handle);

  const apply = (): void => {
    element.dataset.orientation = orientation;
    element.style.setProperty('--at', String(position));
    after.style.setProperty('clip-path', clipOf(orientation, position));
    handle.setAttribute('aria-valuenow', String(Math.round(position)));
    handle.setAttribute('aria-orientation', orientation);
    fitTags();
  };

  const fitTags = (): void => {
    const box = element.getBoundingClientRect();
    const along = (el: Element): number => {
      const rect = el.getBoundingClientRect();
      return orientation === 'horizontal' ? rect.width : rect.height;
    };
    const shown = tagsShown({
      position,
      length: orientation === 'horizontal' ? box.width : box.height,
      before: along(tags.before),
      after: along(tags.after),
    });
    tags.before.classList.toggle('gone', !shown.before);
    tags.after.classList.toggle('gone', !shown.after);
  };

  const moveTo = (e: PointerEvent): void => {
    const box = element.getBoundingClientRect();
    position =
      orientation === 'horizontal'
        ? positionAt({ pointer: e.clientX, origin: box.left, length: box.width })
        : positionAt({ pointer: e.clientY, origin: box.top, length: box.height });
    apply();
  };

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = false;
    onKnob = e.target === knob;
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    moved = true;
    moveTo(e);
  });
  const release = (): void => {
    if (!dragging) return;
    dragging = false;
    // The pointer is captured by the handle, so the click that follows does not reach the knob: a press on it that did not move is the click.
    if (!moved) {
      if (onKnob) turn();
      return;
    }
    settling = true;
    setTimeout(() => {
      settling = false;
    }, 0);
  };
  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);
  const turn = (): void => {
    orientation = orientation === 'horizontal' ? 'vertical' : 'horizontal';
    apply();
  };
  handle.addEventListener('click', (e) => e.stopPropagation());
  handle.addEventListener('keydown', (e) => {
    const step = KEY_STEPS[e.key];
    if (step !== undefined) position = nudge(position, e.shiftKey ? step * SWIPE_STEP_LARGE : step);
    else if (e.key === 'Home') position = SWIPE_MIN;
    else if (e.key === 'End') position = SWIPE_MAX;
    else if (e.key === 'Enter' || e.key === ' ') turn();
    else return;
    apply();
    e.preventDefault();
    e.stopPropagation();
  });

  const draw = (sides: SwipeSides): void => {
    const layout = layoutOf(sides.before.size, sides.after.size);
    element.style.removeProperty('--ratio');
    element.style.removeProperty('--natural');
    if (layout) {
      element.style.setProperty('--ratio', String(layout.box.width / layout.box.height));
      element.style.setProperty('--natural', `${layout.box.width}px`);
    }
    for (const [el, side, share] of [
      [before, sides.before, layout?.shares.before ?? 1],
      [after, sides.after, layout?.shares.after ?? 1],
    ] as const) {
      el.style.setProperty('--share', String(share));
      el.replaceChildren(side.copy);
    }
    apply();
  };

  apply();
  return { element, draw, justDragged: () => settling, refresh: fitTags };
};
