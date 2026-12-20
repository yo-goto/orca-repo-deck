import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'graph-wide');
});
afterAll(() => panel.close());

const lanes = (): HTMLElement => panel.document.querySelector<HTMLElement>('.glanes')!;
const columnSplitter = (): HTMLElement => panel.document.querySelector<HTMLElement>('.gsplit')!;
const sized = (): void => {
  Object.defineProperty(lanes(), 'offsetWidth', { value: 120, configurable: true });
  Object.defineProperty(panel.document.querySelector('.ginner')!, 'clientWidth', { value: 360, configurable: true });
};
const drag = (to: number): void => {
  const win = panel.document.defaultView!;
  const bar = columnSplitter();
  sized();
  Object.defineProperty(bar, 'setPointerCapture', { value: () => undefined, configurable: true });
  bar.dispatchEvent(new win.PointerEvent('pointerdown', { clientX: 0, bubbles: true }));
  bar.dispatchEvent(new win.PointerEvent('pointermove', { clientX: to, bubbles: true }));
};
const release = (): void => {
  const win = panel.document.defaultView!;
  columnSplitter().dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true }));
};

test('graph: a wide graph starts at 120px with a column splitter', () => {
  assert.equal(lanes().style.width, '120px');
  assert.equal(columnSplitter() !== null, true);
});

test('graph: dragging between the columns resizes the lanes and remembers it on release', async () => {
  drag(60);
  assert.equal(lanes().style.width, '180px');
  assert.equal(panel.storage.get('graphLanesW'), undefined);
  release();
  assert.equal(panel.storage.get('graphLanesW'), 180);
  await panel.pick('web');
  await panel.pick('api');
  assert.equal(lanes().style.width, '180px');
});

test('graph: the arrow keys move the column splitter', () => {
  sized();
  const win = panel.document.defaultView!;
  columnSplitter().dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  assert.equal(panel.storage.get('graphLanesW'), 104);
  assert.equal(lanes().style.width, '104px');
});

test('graph: the lanes are not dragged wider than the graph', () => {
  drag(1000);
  release();
  const graph = Number(lanes().querySelector('svg')!.getAttribute('width'));
  assert.equal(panel.storage.get('graphLanesW'), graph);
});
