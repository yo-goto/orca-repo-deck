import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel | undefined;
afterAll(() => panel?.close());

const layout = (mounted: MountedPanel): readonly (string | null)[] =>
  [...mounted.document.querySelector('.panes')!.children].map((el) =>
    el.classList.contains('vsplit') ? 'split' : (el.getAttribute('data-pane') ?? el.className),
  );

test('pane order: a saved order is restored on start, with each splitter facing Details', async () => {
  panel = await mountPanel(Window, 'pane-order');
  assert.deepEqual(layout(panel), ['bookmarks', 'split', 'repo', 'split', 'repos']);
  panel.close();
  panel = undefined;
});

test('pane order: without a repository the pick hint stands where Details is', async () => {
  panel = await mountPanel(Window, 'pane-order-no-repo');
  assert.deepEqual(layout(panel), ['muted pick-hint', 'bookmarks', 'split', 'repos']);
  const lastOpen = panel.document.querySelector<HTMLElement>('.pane[data-pane="repos"]')!;
  assert.ok(lastOpen.style.flex.startsWith('1 1'));
});

test('pane grip: ending a drag without a drop removes the drop line and the dimming', async () => {
  panel?.close();
  panel = await mountPanel(Window, 'pane-order');
  const win = panel.document.defaultView!;
  const drag = (type: string, dataTransfer: DataTransfer) =>
    Object.assign(new win.Event(type, { cancelable: true, bubbles: true }), { dataTransfer });
  const data = new win.DataTransfer();
  data.setDragImage = () => undefined;
  const grip = panel.document.querySelector('.pane[data-pane="repos"] .pane-grip')!;
  grip.dispatchEvent(drag('dragstart', data));
  assert.ok(panel.document.querySelector('.pane[data-dragging]') !== null);
  panel.document.querySelector('.pane[data-pane="bookmarks"]')!.dispatchEvent(drag('dragover', data));
  assert.ok(panel.document.querySelector('.pane[data-drop-side]') !== null);
  grip.dispatchEvent(drag('dragend', data));
  assert.ok(panel.document.querySelector('.pane[data-drop-side]') === null);
  assert.ok(panel.document.querySelector('.pane[data-dragging]') === null);
  assert.deepEqual(panel.storage.get('paneOrder'), ['bookmarks', 'repo', 'repos']);
});

test('pane order: right-clicking a button in a header keeps its own behaviour and opens no order menu', async () => {
  panel?.close();
  panel = await mountPanel(Window, 'pane-order');
  const win = panel.document.defaultView!;
  const button = panel.document.querySelector('.pane[data-pane="repos"] .pane-head .btn')!;
  button.dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  assert.ok(panel.document.querySelector('.menu') === null);
});
