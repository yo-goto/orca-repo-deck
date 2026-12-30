import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks-pane', {});
});
afterAll(() => panel.close());

const pane = (id: string): HTMLElement => {
  const el = panel.document.querySelector<HTMLElement>(`.pane[data-pane="${id}"]`);
  assert.ok(el);
  return el;
};
const grip = (id: string): HTMLElement => {
  const el = pane(id).querySelector<HTMLElement>('.pane-head .pane-grip');
  assert.ok(el);
  return el;
};
const order = () => [...panel.document.querySelectorAll<HTMLElement>('.panes > .pane')].map((el) => el.dataset.pane);
const win = () => panel.document.defaultView!;
const drag = (type: string, dataTransfer: DataTransfer) =>
  Object.assign(new (win().Event)(type, { cancelable: true, bubbles: true }), { dataTransfer });
const menuItems = () => [...panel.document.querySelectorAll<HTMLButtonElement>('.menu .menu-item')];
const item = (label: string): HTMLButtonElement => {
  const found = menuItems().find((el) => el.textContent === label);
  assert.ok(found);
  return found;
};
const openMenu = (id: string) =>
  pane(id)
    .querySelector('.pane-head')!
    .dispatchEvent(
      new (win().MouseEvent)('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }),
    );

test('pane reorder: the movable panes have a grip, in the default order', async () => {
  await panel.pick('api');
  assert.deepEqual(order(), ['repos', 'bookmarks', 'repo']);
  for (const id of ['repos', 'bookmarks', 'repo']) assert.equal(grip(id).getAttribute('draggable'), 'true');
});

test('pane reorder: dropping the Bookmarks grip on Details moves it below, and the order is saved', async () => {
  await panel.pick('api');
  const data = new (win().DataTransfer)();
  grip('bookmarks').dispatchEvent(drag('dragstart', data));
  assert.equal(data.effectAllowed, 'move');
  const over = drag('dragover', data);
  pane('repo').dispatchEvent(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(pane('repo').dataset.dropSide, 'after');
  pane('repo').dispatchEvent(drag('drop', data));
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
  assert.deepEqual(panel.storage.get('paneOrder'), ['repos', 'repo', 'bookmarks']);
  assert.ok(panel.document.querySelector('[data-drop-side]') === null);
});

test('pane reorder: a drop that did not start on a grip changes nothing', () => {
  const before = order();
  const foreign = new (win().DataTransfer)();
  foreign.setData('text/plain', 'bookmarks');
  const over = drag('dragover', foreign);
  pane('repos').dispatchEvent(over);
  assert.equal(over.defaultPrevented, false);
  pane('repos').dispatchEvent(drag('drop', foreign));
  assert.deepEqual(order(), before);
});

test('pane reorder: the pane below Details still shows its splitter above it', () => {
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
  const kids = [...panel.document.querySelector('.panes')!.children].map((el) =>
    el.classList.contains('vsplit') ? 'split' : el.getAttribute('data-pane'),
  );
  assert.deepEqual(kids, ['repos', 'split', 'repo', 'split', 'bookmarks']);
});

test('pane reorder: the header menu moves a pane up and down, and disables the move at the ends', () => {
  openMenu('bookmarks');
  assert.equal(item('Move down').disabled, true);
  assert.equal(item('Move up').disabled, false);
  item('Move up').click();
  assert.deepEqual(order(), ['repos', 'bookmarks', 'repo']);
  assert.deepEqual(panel.storage.get('paneOrder'), ['repos', 'bookmarks', 'repo']);
});

test('pane reorder: Reset pane order restores the default and is disabled while it is the default', () => {
  openMenu('repo');
  assert.equal(item('Reset pane order').disabled, true);
  item('Move up').click();
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
  openMenu('repo');
  item('Reset pane order').click();
  assert.deepEqual(order(), ['repos', 'bookmarks', 'repo']);
});

test('pane reorder: Alt and an arrow on the grip move the pane and keep the focus on it', () => {
  grip('bookmarks').focus();
  grip('bookmarks').dispatchEvent(
    new (win().KeyboardEvent)('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
  );
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
  assert.ok(panel.document.activeElement === grip('bookmarks'));
  grip('bookmarks').dispatchEvent(new (win().KeyboardEvent)('keydown', { key: 'ArrowDown', bubbles: true }));
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
});

test('pane reorder: a pane below Details grows when its splitter moves up, by key and by drag', () => {
  assert.deepEqual(order(), ['repos', 'repo', 'bookmarks']);
  const bar = pane('bookmarks').previousElementSibling as HTMLElement;
  assert.ok(bar.classList.contains('vsplit'));
  const key = (name: string) => bar.dispatchEvent(new (win().KeyboardEvent)('keydown', { key: name, bubbles: true }));
  const share = () => Number(panel.storage.get('bookmarksR'));
  const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual}`);
  key('ArrowUp');
  const grown = share();
  key('ArrowDown');
  near(share(), grown - 0.05);
  near(grown, 0.35);

  Object.defineProperty(panel.document.querySelector('.panes'), 'clientHeight', { value: 600 });
  Object.defineProperty(pane('bookmarks'), 'offsetHeight', { value: 100 });
  Object.defineProperty(bar, 'setPointerCapture', { value: () => undefined });
  const point = (type: string, clientY: number) =>
    bar.dispatchEvent(new (win().PointerEvent)(type, { clientY, bubbles: true }));
  point('pointerdown', 100);
  point('pointermove', 40);
  near(parseFloat(pane('bookmarks').style.maxHeight), (160 / 600) * 100);
  point('pointerup', 40);
  near(share(), 160 / 600);
});

test('pane reorder: collapsing a pane still works after a move', async () => {
  const toggle = () => panel.click(pane('bookmarks').querySelector('.pane-toggle'));
  await toggle();
  assert.ok(pane('bookmarks').classList.contains('collapsed'));
  await toggle();
  assert.ok(!pane('bookmarks').classList.contains('collapsed'));
});
