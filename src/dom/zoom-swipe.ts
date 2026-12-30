// The swipe mode of the enlarged view: the After picture over the Before one, cut at a line the reader drags.
import {
  SWIPE_MAX,
  SWIPE_MIN,
  SWIPE_START,
  SWIPE_STEP,
  SWIPE_STEP_LARGE,
  angleOf,
  axisOf,
  clampPosition,
  layoutOf,
  lineAtEdge,
  lineOf,
  nudge,
  shareAt,
  tagsShown,
  turnClockwise,
  withLine,
  type PictureSize,
  type SwipeDirection,
  type SwipePoint,
} from '../core/diff/zoom-swipe';
import { t } from '../core/i18n/i18n';

export const SWIPE_CSS = `
.zoom-swipe { --swipe-room:16px; --ratio:1.5; --natural:0px; --fit:min(100cqw, 100cqh * var(--ratio)); --kx:50; --ky:50;
  position:relative; flex:none; width:var(--fit); aspect-ratio:var(--ratio); margin:auto; cursor:zoom-in }
.zoom-swipe[hidden] { display:none }
.zoom-stage:has(> .zoom-swipe:not([hidden])) { padding:var(--swipe-room) }
.zoom-swipe-clip { position:absolute; inset:0 }
.zoom-swipe[data-axis=horizontal] .zoom-swipe-clip { clip-path:inset(0 calc(-1 * var(--swipe-room))) }
.zoom-swipe[data-axis=vertical] .zoom-swipe-clip { clip-path:inset(calc(-1 * var(--swipe-room)) 0) }
.zoom-swipe[aria-pressed=true] { width:max(var(--natural), 2 * var(--fit)); cursor:zoom-out }
@property --turn { syntax:'<angle>'; inherits:false; initial-value:0deg }
.zoom-swipe-layer { position:absolute; inset:0; background:var(--orca-background) }
.zoom-swipe-layer.after { mask-image:conic-gradient(from var(--turn) at calc(var(--kx) * 1%) calc(var(--ky) * 1%), black 0 180deg, transparent 180deg);
  transition:--turn .2s ease-out }
.zoom-swipe-layer > * { display:block; width:calc(var(--share, 1) * 100%) !important; max-width:none !important; height:auto !important }
.zoom-swipe-layer > img { background:repeating-conic-gradient(var(--diff-blank-bg) 0 25%, transparent 0 50%) 0 0 / 16px 16px }
.zoom-swipe-handle { position:absolute; touch-action:none; cursor:ew-resize }
.zoom-swipe-line { position:absolute; background:var(--orca-foreground); box-shadow:0 0 0 1px var(--orca-background) }
.zoom-swipe-knob { position:absolute; width:26px; height:26px; margin:-13px 0 0 -13px; border-radius:50%;
  display:grid; place-items:center; font-size:14px; line-height:1; cursor:pointer;
  color:var(--orca-background); background:var(--orca-foreground); border:2px solid var(--orca-background) }
.zoom-swipe-knob::before { content:'\\27F3' }
.zoom-swipe { container-type:size }
.zoom-swipe-tag { position:absolute; top:6px; left:6px; font-size:10px; padding:1px 6px; border-radius:9px;
  pointer-events:none; transition:translate .2s ease-out, opacity .12s; color:var(--orca-foreground); background:var(--orca-background);
  border:1px solid var(--diff-line-strong) }
.zoom-swipe-tag.gone { opacity:0 }
.zoom-swipe[data-direction=right] .zoom-swipe-tag.before, .zoom-swipe[data-direction=top] .zoom-swipe-tag.after { translate:0 0 }
.zoom-swipe[data-direction=right] .zoom-swipe-tag.after, .zoom-swipe[data-direction=bottom] .zoom-swipe-tag.before { translate:calc(100cqw - 100% - 12px) 0 }
.zoom-swipe[data-direction=bottom] .zoom-swipe-tag.after, .zoom-swipe[data-direction=left] .zoom-swipe-tag.before { translate:calc(100cqw - 100% - 12px) calc(100cqh - 100% - 12px) }
.zoom-swipe[data-direction=left] .zoom-swipe-tag.after, .zoom-swipe[data-direction=top] .zoom-swipe-tag.before { translate:0 calc(100cqh - 100% - 12px) }
.zoom-swipe-handle:focus-visible { outline:2px solid var(--orca-foreground); outline-offset:-2px }
.zoom-swipe[data-axis=horizontal] .zoom-swipe-handle { top:0; bottom:0; left:calc(var(--kx) * 1%); width:24px; margin-left:-12px }
.zoom-swipe[data-axis=horizontal] .zoom-swipe-line { top:-4000px; bottom:-4000px; left:calc(var(--kx) * 1% - 1px); width:2px; transform-origin:1px calc(4000px + var(--ky) * 1cqh) }
.zoom-swipe[data-axis=horizontal] .zoom-swipe-knob { left:50%; top:calc(var(--ky) * 1%) }
.zoom-swipe[data-axis=vertical] .zoom-swipe-handle { left:0; right:0; top:calc(var(--ky) * 1%); height:24px; margin-top:-12px; cursor:ns-resize }
.zoom-swipe[data-axis=vertical] .zoom-swipe-line { left:-4000px; right:-4000px; top:calc(var(--ky) * 1% - 1px); height:2px; transform-origin:calc(4000px + var(--kx) * 1cqw) 1px }
@keyframes zoom-swipe-turn { from { transform:rotate(-90deg) } to { transform:none } }
.zoom-swipe.turning .zoom-swipe-line { animation:zoom-swipe-turn .2s ease-out }
@media (prefers-reduced-motion:reduce) { .zoom-swipe.turning .zoom-swipe-line { animation:none } .zoom-swipe-layer.after { transition:none } .zoom-swipe-tag { transition:opacity .12s } }
.zoom-swipe[data-axis=vertical] .zoom-swipe-knob { top:50%; left:calc(var(--kx) * 1%) }
.zoom-swipe[data-edge] .zoom-swipe-knob { color:var(--orca-foreground); background:var(--orca-background); border-color:var(--orca-foreground) }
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

const clipElement = (): HTMLElement => {
  const el = document.createElement('div');
  el.className = 'zoom-swipe-clip';
  return el;
};

const lineElement = (): HTMLElement => {
  const el = document.createElement('div');
  el.className = 'zoom-swipe-line';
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
  let direction: SwipeDirection = 'right';
  // Counted past a full turn, so that the angle only ever grows and the swing goes clockwise.
  let angle = angleOf(direction);
  let point: SwipePoint = { x: SWIPE_START, y: SWIPE_START };
  let moved = false;
  let onKnob = false;
  let grab: SwipePoint = { x: 0, y: 0 };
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
  const cut = clipElement();
  cut.append(before, after, tags.before, tags.after, lineElement());
  element.append(cut, handle);

  const apply = (): void => {
    const axis = axisOf(direction);
    element.dataset.direction = direction;
    element.dataset.axis = axis;
    element.toggleAttribute('data-edge', lineAtEdge(direction, point));
    element.style.setProperty('--kx', String(point.x));
    element.style.setProperty('--ky', String(point.y));
    after.style.setProperty('--turn', `${angle}deg`);
    handle.setAttribute('aria-valuenow', String(Math.round(lineOf(direction, point))));
    handle.setAttribute('aria-orientation', axis);
    fitTags();
  };

  const fitTags = (): void => {
    const box = element.getBoundingClientRect();
    const horizontal = axisOf(direction) === 'horizontal';
    const along = (el: Element): number => {
      const rect = el.getBoundingClientRect();
      return horizontal ? rect.width : rect.height;
    };
    const shown = tagsShown({
      direction,
      position: lineOf(direction, point),
      length: horizontal ? box.width : box.height,
      before: along(tags.before),
      after: along(tags.after),
    });
    tags.before.classList.toggle('gone', !shown.before);
    tags.after.classList.toggle('gone', !shown.after);
  };

  // Where the pointer is, as shares of the box; past 0 and 100 outside it, so that the grab offset does not stop the knob short of an edge.
  const pointerAt = (e: PointerEvent): SwipePoint => {
    const box = element.getBoundingClientRect();
    return {
      x: shareAt({ pointer: e.clientX, origin: box.left, length: box.width }),
      y: shareAt({ pointer: e.clientY, origin: box.top, length: box.height }),
    };
  };

  // The knob follows the pointer when it was taken by the knob; the line alone moves when it was taken by the line.
  const moveTo = (e: PointerEvent): void => {
    const at = pointerAt(e);
    const target = { x: at.x + grab.x, y: at.y + grab.y };
    point = onKnob
      ? { x: clampPosition(target.x), y: clampPosition(target.y) }
      : withLine(direction, point, axisOf(direction) === 'horizontal' ? target.x : target.y);
    apply();
  };

  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = false;
    onKnob = e.target === knob;
    // Keeps the line, or the knob, where it is under the pointer, so taking hold does not move it.
    const at = pointerAt(e);
    grab = { x: point.x - at.x, y: point.y - at.y };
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
    direction = turnClockwise(direction);
    angle += 90;
    apply();
    // The new line starts turned back a quarter, as the old one looked, and swings to its place. After shows its new side at once.
    element.classList.remove('turning');
    // Reading the layout restarts the animation when a turn comes before the last one ended.
    element.getBoundingClientRect();
    element.classList.add('turning');
  };
  handle.addEventListener('animationend', () => element.classList.remove('turning'));
  handle.addEventListener('click', (e) => e.stopPropagation());
  handle.addEventListener('keydown', (e) => {
    const step = KEY_STEPS[e.key];
    const line = lineOf(direction, point);
    if (step !== undefined)
      point = withLine(direction, point, nudge(line, e.shiftKey ? step * SWIPE_STEP_LARGE : step));
    else if (e.key === 'Home') point = withLine(direction, point, SWIPE_MIN);
    else if (e.key === 'End') point = withLine(direction, point, SWIPE_MAX);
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
