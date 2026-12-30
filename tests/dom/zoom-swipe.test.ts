import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';

const win = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of Object.getOwnPropertyNames(win)) {
  if (k in g) continue;
  try {
    g[k] = (win as unknown as Record<string, unknown>)[k];
  } catch {
    // read-only on globalThis
  }
}
g.window = win;
g.document = win.document;

const { markZoomable, zoomOnActivate } = await import('../../src/dom/zoom');
const { imageDiff } = await import('../../src/dom/image-diff');

const svg = (width: number, height: number, label: string): string =>
  `<svg viewBox="0 0 ${width} ${height}"><text>${label}</text></svg>`;

const host = document.createElement('div');
document.body.append(host);
zoomOnActivate(host);

const open = (before = svg(200, 100, 'old'), after = svg(400, 150, 'new')): void => {
  host.innerHTML = `<div class="img-diff"><div class="before">${before}</div><div class="after">${after}</div></div>`;
  markZoomable(host);
  click(host.querySelector('.after svg'));
};

const click = (el: Element | null | undefined): void => {
  el?.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as unknown as Event);
};
const press = (el: Element | null | undefined, key: string, shiftKey = false): void => {
  el?.dispatchEvent(new win.KeyboardEvent('keydown', { key, shiftKey, bubbles: true }) as unknown as Event);
};
const pointer = (el: Element | null | undefined, type: string, at: { x: number; y: number }): void => {
  const e = new win.MouseEvent(type, { bubbles: true, clientX: at.x, clientY: at.y });
  Object.assign(e, { pointerId: 1 });
  el?.dispatchEvent(e as unknown as Event);
};

const zoom = () => document.querySelector('dialog.zoom');
const stage = () => zoom()?.querySelector('.zoom-stage');
const swipe = () => zoom()?.querySelector<HTMLElement>('.zoom-swipe');
const handle = () => zoom()?.querySelector<HTMLElement>('.zoom-swipe-handle');
const tab = (name: string) => [...(zoom()?.querySelectorAll('button') ?? [])].find((b) => b.textContent === name);
const turned = () => swipe()?.querySelector<HTMLElement>('.zoom-swipe-layer.after')?.style.getPropertyValue('--turn');
const at = () => Number(handle()?.getAttribute('aria-valuenow'));
// A press on the knob: the handle holds the pointer, so the end of it comes to the handle.
const tap = (): void => {
  pointer(knob(), 'pointerdown', { x: 300, y: 0 });
  pointer(handle(), 'pointerup', { x: 300, y: 0 });
  click(handle());
};
const knob = () => handle()?.querySelector('.zoom-swipe-knob');
const side = () => zoom()?.querySelector('.zoom-media svg text')?.textContent;

// A box of 400 x 300 at (100, 50): the line is 25% of it at x = 200 and at y = 125.
const sized = (): void => {
  const el = swipe();
  if (!el) return;
  el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 400, height: 300 }) as DOMRect;
};
const swiped = (): void => {
  open();
  tab('Swipe')?.click();
  sized();
};

beforeEach(() => {
  vi.useFakeTimers();
  for (const dialog of document.querySelectorAll('dialog.zoom')) dialog.remove();
});

const kx = () => swipe()?.style.getPropertyValue('--kx');
const ky = () => swipe()?.style.getPropertyValue('--ky');

afterEach(() => {
  vi.useRealTimers();
});

test('swipe: dragging the line moves it within the stage, and not the knob', () => {
  swiped();
  assert.deepEqual([turned(), kx(), ky()], ['0deg', '50', '50']);
  // Taking hold of the line, away from the knob, does not move it.
  pointer(handle(), 'pointerdown', { x: 300, y: 80 });
  assert.equal(at(), 50);
  pointer(handle(), 'pointermove', { x: 200, y: 80 });
  assert.equal(kx(), '25');
  assert.equal(ky(), '50');
  pointer(handle(), 'pointermove', { x: 9999, y: 80 });
  assert.equal(at(), 100);
  pointer(handle(), 'pointermove', { x: -50, y: 80 });
  assert.equal(at(), 0);
  pointer(handle(), 'pointerup', { x: -50, y: 80 });
  pointer(handle(), 'pointermove', { x: 300, y: 80 });
  assert.equal(at(), 0);
});

test('swipe: dragging the knob takes the line along with it, up and down too, within the stage', () => {
  swiped();
  pointer(knob(), 'pointerdown', { x: 300, y: 200 });
  pointer(handle(), 'pointermove', { x: 200, y: 170 });
  assert.equal(kx(), '25');
  assert.equal(ky(), '40');
  pointer(handle(), 'pointermove', { x: 9999, y: -999 });
  assert.deepEqual([kx(), ky()], ['100', '0']);
});

test('swipe: after a turn, dragging the line moves it up and down and the knob follows only when taken', () => {
  swiped();
  tap();
  // Taken by the line, away from the knob: only the line moves, so the knob keeps its share across.
  pointer(handle(), 'pointerdown', { x: 0, y: 200 });
  pointer(handle(), 'pointermove', { x: 500, y: 125 });
  pointer(handle(), 'pointerup', { x: 500, y: 125 });
  assert.deepEqual([kx(), ky()], ['50', '25']);
  // Taken by the knob: both move.
  pointer(knob(), 'pointerdown', { x: 300, y: 125 });
  pointer(handle(), 'pointermove', { x: 200, y: 170 });
  assert.deepEqual([kx(), ky()], ['25', '40']);
});

test('swipe: a cancelled drag lets go of the line', () => {
  swiped();
  pointer(handle(), 'pointerdown', { x: 300, y: 0 });
  pointer(handle(), 'pointercancel', { x: 300, y: 0 });
  pointer(handle(), 'pointermove', { x: 200, y: 0 });
  assert.equal(at(), 50);
});

test('swipe: the line is a slider with its value and orientation, reachable by keyboard', () => {
  swiped();
  const attrs = () =>
    ['role', 'tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-orientation'].map((n) =>
      handle()?.getAttribute(n),
    );
  assert.deepEqual(attrs(), ['slider', '0', '0', '100', '50', 'horizontal']);
  assert.equal((handle()?.getAttribute('aria-label') ?? '') !== '', true);
  tap();
  assert.deepEqual(attrs().slice(4), ['50', 'vertical']);
});

test('swipe: the up and left arrows move the line back, and stop at the start', () => {
  swiped();
  press(handle(), 'ArrowUp');
  press(handle(), 'ArrowLeft');
  assert.equal(at(), 48);
  press(handle(), 'ArrowUp', true);
  press(handle(), 'ArrowUp', true);
  press(handle(), 'ArrowUp', true);
  press(handle(), 'ArrowUp', true);
  press(handle(), 'ArrowUp', true);
  press(handle(), 'ArrowUp', true);
  assert.equal(at(), 0);
});

test('swipe: arrow keys move the line only on the handle', () => {
  swiped();
  press(handle(), 'ArrowRight');
  press(handle(), 'ArrowRight');
  press(handle(), 'ArrowDown');
  assert.equal(at(), 53);
  press(handle(), 'ArrowLeft', true);
  assert.equal(at(), 43);
  press(handle(), 'End');
  assert.equal(at(), 100);
  press(handle(), 'Home');
  assert.equal(at(), 0);
  // Not a switch of the side, and the view stays open and in the swipe mode.
  assert.equal(tab('Swipe')?.getAttribute('aria-pressed'), 'true');
  assert.equal(zoom() === null, false);
  // Outside the handle the arrows still switch the side.
  press(swipe(), 'ArrowLeft');
  assert.equal(tab('Before')?.getAttribute('aria-pressed'), 'true');
  assert.equal(side(), 'old');
});

test('swipe: the knob turns the line a quarter clockwise around itself', () => {
  swiped();
  pointer(knob(), 'pointerdown', { x: 300, y: 200 });
  pointer(handle(), 'pointermove', { x: 200, y: 170 });
  pointer(handle(), 'pointerup', { x: 200, y: 170 });
  const state = () => [turned(), handle()?.getAttribute('aria-orientation'), kx(), ky()];
  assert.deepEqual(state(), ['0deg', 'horizontal', '25', '40']);
  // The knob stays at 25% across and 40% down while the line turns around it, and the angle only grows.
  tap();
  assert.deepEqual(state(), ['90deg', 'vertical', '25', '40']);
  tap();
  assert.deepEqual(state(), ['180deg', 'horizontal', '25', '40']);
  tap();
  assert.deepEqual(state(), ['270deg', 'vertical', '25', '40']);
  tap();
  assert.deepEqual(state(), ['360deg', 'horizontal', '25', '40']);
});

test('swipe: a turn plays the swing of the line once, and it ends with the animation', () => {
  swiped();
  assert.equal(swipe()?.classList.contains('turning'), false);
  tap();
  assert.equal(swipe()?.classList.contains('turning'), true);
  handle()?.dispatchEvent(new win.Event('animationend') as unknown as Event);
  assert.equal(swipe()?.classList.contains('turning'), false);
  // After already has its new side while the line swings: the mask turns with it.
  press(handle(), 'Enter');
  assert.equal(swipe()?.classList.contains('turning'), true);
  assert.equal(turned(), '180deg');
});

test('swipe: Enter and Space on the line turn it too', () => {
  swiped();
  press(handle(), 'Enter');
  assert.equal(handle()?.getAttribute('aria-orientation'), 'vertical');
  press(handle(), ' ');
  assert.equal(turned(), '180deg');
  assert.equal(zoom() === null, false);
});

test('swipe: arrow keys move the line along its axis after a turn', () => {
  swiped();
  tap();
  press(handle(), 'ArrowDown');
  assert.equal(at(), 51);
  assert.equal(ky(), '51');
  press(handle(), 'ArrowRight');
  assert.equal(at(), 52);
});

test('swipe: the end of a drag that began on the knob does not turn the line', () => {
  swiped();
  pointer(knob(), 'pointerdown', { x: 300, y: 0 });
  pointer(handle(), 'pointermove', { x: 320, y: 0 });
  pointer(handle(), 'pointerup', { x: 320, y: 0 });
  click(handle());
  assert.equal(handle()?.getAttribute('aria-orientation'), 'horizontal');
  assert.equal(at(), 55);
  // A press on the knob without a move, some time later, turns it.
  vi.runAllTimers();
  tap();
  assert.equal(handle()?.getAttribute('aria-orientation'), 'vertical');
  assert.equal(zoom() === null, false);
  assert.equal(swipe()?.getAttribute('aria-pressed'), 'false');
});

test('swipe: a press on the line away from the knob does not turn it', () => {
  swiped();
  pointer(handle(), 'pointerdown', { x: 300, y: 0 });
  pointer(handle(), 'pointerup', { x: 300, y: 0 });
  assert.equal(handle()?.getAttribute('aria-orientation'), 'horizontal');
});

// Labels of 60 x 20 in a box of 400 x 300.
const labelled = (): void => {
  swiped();
  for (const name of ['before', 'after']) {
    const tag = swipe()?.querySelector<HTMLElement>(`.zoom-swipe-tag.${name}`);
    if (tag) tag.getBoundingClientRect = () => ({ width: 60, height: 20 }) as DOMRect;
  }
};
const gone = () =>
  ['before', 'after'].map((n) => swipe()?.querySelector(`.zoom-swipe-tag.${n}`)?.classList.contains('gone'));

test('swipe: a label fades out as the line comes to it, and back when the line leaves', () => {
  labelled();
  pointer(handle(), 'pointerdown', { x: 300, y: 0 });
  assert.deepEqual(gone(), [false, false]);
  // The line at 40 px: no room for Before (60 + 12) on its left.
  pointer(handle(), 'pointermove', { x: 140, y: 0 });
  assert.deepEqual(gone(), [true, false]);
  // The line at 360 px: no room for After on its right.
  pointer(handle(), 'pointermove', { x: 460, y: 0 });
  assert.deepEqual(gone(), [false, true]);
  pointer(handle(), 'pointermove', { x: 300, y: 0 });
  assert.deepEqual(gone(), [false, false]);
});

test('swipe: fits the labels along the height for a line across', () => {
  labelled();
  tap();
  pointer(handle(), 'pointerdown', { x: 0, y: 200 });
  // The line at 20 px of 300: no room for Before (20 + 12); at 290 px: none for After.
  pointer(handle(), 'pointermove', { x: 0, y: 70 });
  assert.deepEqual(gone(), [true, false]);
  pointer(handle(), 'pointermove', { x: 0, y: 340 });
  assert.deepEqual(gone(), [false, true]);
});

test('swipe: after a half turn, After is on the near side and its label goes first', () => {
  labelled();
  tap();
  tap();
  pointer(handle(), 'pointerdown', { x: 300, y: 0 });
  pointer(handle(), 'pointermove', { x: 140, y: 0 });
  assert.deepEqual(gone(), [false, true]);
});

test('swipe: names which side each picture is', () => {
  swiped();
  assert.deepEqual(
    [...(swipe()?.querySelectorAll('.zoom-swipe-tag') ?? [])].map((e) => e.textContent),
    ['Before', 'After'],
  );
});

test('swipe: the end of a drag neither closes the view nor toggles the zoom', () => {
  swiped();
  const zoomed = () => swipe()?.getAttribute('aria-pressed');
  pointer(handle(), 'pointerdown', { x: 200, y: 0 });
  pointer(handle(), 'pointermove', { x: 220, y: 0 });
  pointer(handle(), 'pointerup', { x: 220, y: 0 });
  // The click that follows a drag may land on the handle, the picture, the stage or the margin.
  for (const target of [handle(), swipe(), stage(), zoom()]) click(target);
  assert.equal(zoom() === null, false);
  assert.equal(zoomed(), 'false');
  // A later click is a click again.
  vi.runAllTimers();
  click(swipe());
  assert.equal(zoomed(), 'true');
  click(stage());
  assert.equal(zoom() === null, true);
});

test('swipe: a click on the handle itself neither closes nor zooms', () => {
  swiped();
  click(handle());
  assert.equal(zoom() === null, false);
  assert.equal(swipe()?.getAttribute('aria-pressed'), 'false');
});

test('swipe: keeps the zoom when the mode changes', () => {
  open();
  click(zoom()?.querySelector('.zoom-media'));
  tab('Swipe')?.click();
  assert.equal(swipe()?.getAttribute('aria-pressed'), 'true');
});

test('swipe: draws two pictures of different sizes at one scale', () => {
  open(svg(200, 100, 'old'), svg(400, 150, 'new'));
  tab('Swipe')?.click();
  const share = (name: string) => swipe()?.querySelector<HTMLElement>(`.${name}`)?.style.getPropertyValue('--share');
  assert.equal(share('after'), '1');
  assert.equal(share('before'), '0.5');
  assert.equal(swipe()?.style.getPropertyValue('--natural'), '400px');
  assert.equal(Number(swipe()?.style.getPropertyValue('--ratio')), 400 / 150);
});

test('swipe: draws two images at one scale, sized by their natural sizes', () => {
  const img = (src: string, width: number, height: number) => {
    const el = document.createElement('img');
    el.setAttribute('src', src);
    Object.defineProperty(el, 'naturalWidth', { value: width });
    Object.defineProperty(el, 'naturalHeight', { value: height });
    return el;
  };
  const [oldPicture, newPicture] = [
    img('data:image/png;base64,old', 100, 100),
    img('data:image/png;base64,new', 300, 200),
  ];
  host.innerHTML = '<div class="img-diff"><div class="before"></div><div class="after"></div></div>';
  host.querySelector('.before')?.append(oldPicture);
  host.querySelector('.after')?.append(newPicture);
  markZoomable(host);
  click(newPicture);
  tab('Swipe')?.click();
  const layer = (name: string) => swipe()?.querySelector<HTMLElement>(`.${name}`);
  assert.equal(layer('before')?.querySelector('img')?.getAttribute('src'), 'data:image/png;base64,old');
  assert.equal(layer('after')?.querySelector('img')?.getAttribute('src'), 'data:image/png;base64,new');
  assert.equal(Number(layer('before')?.style.getPropertyValue('--share')), 1 / 3);
  assert.equal(layer('after')?.style.getPropertyValue('--share'), '1');
  assert.equal(swipe()?.style.getPropertyValue('--natural'), '300px');
});

test('swipe: draws the two versions of an image file at one scale', () => {
  const [oldUrl, newUrl] = ['data:image/png;base64,old', 'data:image/png;base64,new'];
  const payload = {
    title: 'unstaged',
    file: 'p.png',
    diff: '',
    images: { data: { a: oldUrl, b: newUrl }, before: { 'p.png': 'a' }, after: { 'p.png': 'b' } },
  };
  host.replaceChildren(imageDiff(payload, false));
  // The browser knows the size once the picture has loaded; a 2x screenshot has twice the pixels of the old one.
  for (const [side, [width, height]] of [
    ['before', [150, 100]],
    ['after', [300, 200]],
  ] as const) {
    const img = host.querySelector<HTMLImageElement>(`.img-side.${side} img`);
    if (!img) throw new Error(`no ${side} picture`);
    Object.defineProperty(img, 'naturalWidth', { value: width });
    Object.defineProperty(img, 'naturalHeight', { value: height });
  }
  click(host.querySelector('.img-side.after img'));
  tab('Swipe')?.click();
  const layer = (name: string) => swipe()?.querySelector<HTMLElement>(`.${name}`);
  assert.equal(layer('before')?.querySelector('img')?.getAttribute('src'), oldUrl);
  assert.equal(layer('after')?.querySelector('img')?.getAttribute('src'), newUrl);
  assert.equal(layer('before')?.style.getPropertyValue('--share'), '0.5');
  assert.equal(layer('after')?.style.getPropertyValue('--share'), '1');
  assert.equal(swipe()?.style.getPropertyValue('--natural'), '300px');
  assert.equal(Number(swipe()?.style.getPropertyValue('--ratio')), 3 / 2);
});

test('swipe: Escape still closes the view from the handle', () => {
  swiped();
  press(handle(), 'Escape');
  assert.equal(zoom() === null, true);
});

test('swipe edge: the box is marked only while the line is at an edge, for every direction', () => {
  swiped();
  const marked = () => swipe()?.hasAttribute('data-edge');
  assert.equal(marked(), false);
  press(handle(), 'End');
  assert.equal(marked(), true);
  press(handle(), 'ArrowLeft');
  assert.equal(marked(), false);
  press(handle(), 'Home');
  assert.equal(marked(), true);
  for (const _ of [1, 2, 3]) {
    tap();
    press(handle(), 'End');
    assert.equal(marked(), true);
    press(handle(), 'ArrowLeft');
    assert.equal(marked(), false);
    press(handle(), 'Home');
    assert.equal(marked(), true);
  }
});

test('swipe edge: the knob is outside the part that clips the pictures and the line', () => {
  swiped();
  const clip = swipe()?.querySelector('.zoom-swipe-clip');
  assert.ok(clip);
  const inside = (el: Element | null | undefined): boolean => el !== null && el !== undefined && clip.contains(el);
  assert.equal(inside(swipe()?.querySelector('.zoom-swipe-layer.before')), true);
  assert.equal(inside(swipe()?.querySelector('.zoom-swipe-layer.after')), true);
  assert.equal(inside(swipe()?.querySelector('.zoom-swipe-line')), true);
  assert.equal(inside(knob()), false);
  assert.equal(inside(handle()), false);
});

test('swipe edge: dragging the line past either end of the box reaches the edge, wherever the line was taken', () => {
  for (const taken of [292, 300, 308]) {
    for (const [far, expected] of [
      [-500, 0],
      [9999, 100],
    ] as const) {
      swiped();
      pointer(handle(), 'pointerdown', { x: taken, y: 80 });
      pointer(handle(), 'pointermove', { x: far, y: 80 });
      assert.equal(at(), expected);
      assert.equal(swipe()?.hasAttribute('data-edge'), true);
      pointer(handle(), 'pointerup', { x: far, y: 80 });
      document.querySelector('dialog.zoom')?.remove();
    }
  }
});

test('swipe edge: the same past the top and the bottom for a line across', () => {
  for (const taken of [192, 200, 208]) {
    for (const [far, expected] of [
      [-500, 0],
      [9999, 100],
    ] as const) {
      swiped();
      tap();
      pointer(handle(), 'pointerdown', { x: 300, y: taken });
      pointer(handle(), 'pointermove', { x: 300, y: far });
      assert.equal(at(), expected);
      assert.equal(swipe()?.hasAttribute('data-edge'), true);
      pointer(handle(), 'pointerup', { x: 300, y: far });
      document.querySelector('dialog.zoom')?.remove();
    }
  }
});
