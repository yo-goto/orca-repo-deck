import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'graph');
  await panel.pick('api');
  await panel.click(panel.document.querySelector('.grow:not(.unc)'));
});
afterAll(() => panel.close());

const pane = (id: string): HTMLElement => {
  const el = panel.document.querySelector<HTMLElement>(`.pane[data-pane="${id}"]`);
  assert.ok(el);
  return el;
};
const win = () => panel.document.defaultView!;
const drag = (type: string, dataTransfer: DataTransfer) =>
  Object.assign(new (win().Event)(type, { cancelable: true, bubbles: true }), { dataTransfer });
const order = () => [...panel.document.querySelectorAll<HTMLElement>('.panes > .pane')].map((el) => el.dataset.pane);
const marked = () =>
  [...panel.document.querySelectorAll<HTMLElement>('.pane[data-drop-side]')].map(
    (el) => `${el.dataset.pane}:${el.dataset.dropSide}`,
  );

test('pane grip: the commit pane has no grip but keeps its header aligned with the others', () => {
  assert.ok(pane('commit').querySelector('.pane-head .pane-grip') === null);
  assert.ok(pane('commit').querySelector('.pane-head > .pane-grip-space') !== null);
  assert.ok(pane('repo').querySelector('.pane-head > .pane-grip-space') === null);
});

test('pane reorder: with a commit open, the drop line for a move below Details is at the bottom of the commit pane', () => {
  const data = new (win().DataTransfer)();
  pane('bookmarks').querySelector('.pane-grip')!.dispatchEvent(drag('dragstart', data));
  pane('repo').dispatchEvent(drag('dragover', data));
  assert.deepEqual(marked(), ['commit:after']);
  pane('commit').dispatchEvent(drag('dragover', data));
  assert.deepEqual(marked(), ['commit:after']);
  pane('repos').dispatchEvent(drag('dragover', data));
  assert.deepEqual(marked(), ['repos:before']);
});

test('pane reorder: dropping on the commit pane puts the pane below the commit pane', () => {
  const data = new (win().DataTransfer)();
  pane('bookmarks').querySelector('.pane-grip')!.dispatchEvent(drag('dragstart', data));
  pane('commit').dispatchEvent(drag('drop', data));
  assert.deepEqual(order(), ['repos', 'repo', 'commit', 'bookmarks']);
  assert.deepEqual(panel.storage.get('paneOrder'), ['repos', 'repo', 'bookmarks']);
});
