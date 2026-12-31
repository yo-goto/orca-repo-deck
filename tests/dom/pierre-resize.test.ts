import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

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

const observers: { cb: () => void; targets: Set<Element> }[] = [];
g.ResizeObserver = class {
  targets = new Set<Element>();
  constructor(cb: () => void) {
    observers.push({ cb, targets: this.targets });
  }
  observe(el: Element) {
    this.targets.add(el);
  }
  unobserve() {}
  disconnect() {}
};

const { renderWithPierre } = await import('../../src/dom/pierre');

const DIFF = ['diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -1,3 +1,3 @@', ' one', '-two', '+TWO', ' three'].join(
  '\n',
);

const mountRoot = (width: number): HTMLElement => {
  const root = document.createElement('div');
  Object.defineProperty(root, 'clientWidth', { value: width, writable: true });
  document.body.append(root);
  return root;
};

const pressed = (root: HTMLElement) =>
  root.querySelector<HTMLButtonElement>('.dl button[aria-pressed=true]')?.dataset.mode;

test('pierre: a width change that switches the mode does not redraw inside the observer callback', async () => {
  const root = mountRoot(1000);
  renderWithPierre(root, { title: 't', file: 'x.ts', diff: DIFF, layout: 'auto', splitMinWidth: 900 });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(pressed(root), 'split');

  (root as unknown as { clientWidth: number }).clientWidth = 850;
  for (const o of observers) if (o.targets.has(root)) o.cb();
  // Drawing here changes the height of root in the same frame, which the browser reports as a ResizeObserver loop error.
  assert.equal(pressed(root), 'split');

  await new Promise((r) => setTimeout(r, 100));
  assert.equal(pressed(root), 'unified');
});
