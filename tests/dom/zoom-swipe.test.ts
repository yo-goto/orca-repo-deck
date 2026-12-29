import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { beforeEach, test } from 'vitest';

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
const clip = () => swipe()?.querySelector<HTMLElement>('.after')?.style.getPropertyValue('clip-path');
const at = () => Number(handle()?.getAttribute('aria-valuenow'));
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
  for (const dialog of document.querySelectorAll('dialog.zoom')) dialog.remove();
});

test('swipe: dragging the handle moves the clip position within the stage', () => {
  swiped();
  assert.equal(clip(), 'inset(0 0 0 0%)');
  pointer(handle(), 'pointerdown', { x: 200, y: 0 });
  assert.equal(clip(), 'inset(0 0 0 25%)');
  pointer(handle(), 'pointermove', { x: 300, y: 0 });
  assert.equal(at(), 50);
  pointer(handle(), 'pointermove', { x: 9999, y: 0 });
  assert.equal(at(), 100);
  pointer(handle(), 'pointermove', { x: -50, y: 0 });
  assert.equal(at(), 0);
  pointer(handle(), 'pointerup', { x: -50, y: 0 });
  pointer(handle(), 'pointermove', { x: 300, y: 0 });
  assert.equal(at(), 0);
});

test('swipe: arrow keys move the line only on the handle', () => {
  swiped();
  press(handle(), 'ArrowRight');
  press(handle(), 'ArrowRight');
  press(handle(), 'ArrowDown');
  assert.equal(at(), 3);
  press(handle(), 'ArrowLeft', true);
  assert.equal(at(), 0);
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

test('swipe: switches the line between horizontal and vertical', () => {
  swiped();
  assert.equal(handle()?.getAttribute('aria-orientation'), 'horizontal');
  tab('Top / bottom')?.click();
  assert.equal(handle()?.getAttribute('aria-orientation'), 'vertical');
  assert.equal(tab('Top / bottom')?.getAttribute('aria-pressed'), 'true');
  pointer(handle(), 'pointerdown', { x: 0, y: 125 });
  assert.equal(clip(), 'inset(25% 0 0 0)');
  tab('Top / bottom')?.click();
  assert.equal(handle()?.getAttribute('aria-orientation'), 'horizontal');
  assert.equal(clip(), 'inset(0 0 0 25%)');
});

test('swipe: shows the turning button only in the swipe mode', () => {
  open();
  assert.equal(tab('Top / bottom')?.hidden, true);
  tab('Swipe')?.click();
  assert.equal(tab('Top / bottom')?.hidden, false);
  assert.equal(swipe()?.hidden, false);
  tab('Before')?.click();
  assert.equal(tab('Top / bottom')?.hidden, true);
  assert.equal(swipe()?.hidden, true);
});

test('swipe: the end of a drag neither closes the view nor toggles the zoom', async () => {
  swiped();
  const zoomed = () => swipe()?.getAttribute('aria-pressed');
  pointer(handle(), 'pointerdown', { x: 200, y: 0 });
  pointer(handle(), 'pointerup', { x: 200, y: 0 });
  // The click that follows a drag may land on the handle, the picture, the stage or the margin.
  for (const target of [handle(), swipe(), stage(), zoom()]) click(target);
  assert.equal(zoom() === null, false);
  assert.equal(zoomed(), 'false');
  // A later click is a click again.
  await new Promise((resolve) => setTimeout(resolve, 5));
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

test('swipe: Escape still closes the view from the handle', () => {
  swiped();
  press(handle(), 'Escape');
  assert.equal(zoom() === null, true);
});
