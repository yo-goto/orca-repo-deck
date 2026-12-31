import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';
import { setView, switchView, viewChecked } from './view-menu';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: [{ path: 'README.md', statusLetter: 'M', changeGroup: 'unstaged' }], total: 1 }),
    'repo.tree': () => ({ paths: ['README.md'], dirs: [], ignored: [], total: 1 }),
  });
});
beforeEach(async () => {
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Explorer"]'));
});
afterAll(() => panel.close());

const tools = (): Element => panel.document.querySelector('.pane-repo .list-tools')!;
const viewButton = (): Element => tools().querySelector('button[aria-label="View"]')!;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const slot = (el: Element): string => {
  if (el.classList.contains('search-box')) return 'search';
  if (el.classList.contains('sort-control')) return 'sort';
  if (el.getAttribute('aria-label') === 'View') return 'view';
  return 'action';
};

test('list toolbar: Explorer has a search box with modifiers, a sort, a view menu and actions, in that order', () => {
  const slots = [...tools().children].map(slot);
  assert.deepEqual(slots.slice(0, 3), ['search', 'sort', 'view']);
  assert.ok(slots.slice(3).every((s) => s === 'action'));
  assert.ok(tools().querySelector('.search-box > input.search'), 'the box holds the input');
});

const tab = (label: string) => panel.click(panel.document.querySelector(`button.tab[aria-label="${label}"]`));

test('list toolbar: Changes, Bookmarks and the Bookmarks pane keep the same slots as Explorer', async () => {
  const check = (bar: Element | null): void => {
    assert.ok(bar, 'the list has a toolbar');
    const slots = [...bar.children].map(slot);
    assert.deepEqual(slots.slice(0, 3), ['search', 'sort', 'view']);
    assert.ok(slots.slice(3).every((s) => s === 'action'));
  };
  await tab('Changes');
  check(panel.document.querySelector('.pane-repo .list-tools'));
  await tab('Bookmarks');
  check(panel.document.querySelector('.pane-repo .list-tools'));
  check(panel.document.querySelector('.pane-bookmarks .list-tools'));
});

test('list toolbar: the content search toggle sits inside the search box and shows its state', async () => {
  const toggle = (): Element =>
    tools().querySelector('.search-box button[aria-label="Search the contents of the files"]')!;
  assert.equal(toggle().getAttribute('aria-pressed'), 'false');
  await panel.click(toggle());
  assert.equal(toggle().getAttribute('aria-pressed'), 'true');
  await panel.click(toggle());
  assert.equal(toggle().getAttribute('aria-pressed'), 'false');
});

test('view menu: an item is checked exactly when its switch is on', async () => {
  const checked = async (): Promise<string | null> => {
    await panel.click(viewButton());
    const value = panel.document.querySelector('.menu-item[role="menuitemcheckbox"]')!.getAttribute('aria-checked');
    panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
    return value;
  };
  assert.equal(await checked(), 'false');
  await panel.click(viewButton());
  await panel.click(panel.document.querySelector('.menu-item[role="menuitemcheckbox"]'));
  await settle();
  assert.equal(await checked(), 'true');
  await panel.click(viewButton());
  await panel.click(panel.document.querySelector('.menu-item[role="menuitemcheckbox"]'));
  await settle();
});

test('view menu: the button shows a dot only while a setting differs from its default', async () => {
  assert.ok(!viewButton().classList.contains('has-dot'));
  await panel.click(viewButton());
  await panel.click(panel.document.querySelector('.menu-item[role="menuitemcheckbox"]'));
  await settle();
  assert.ok(viewButton().classList.contains('has-dot'));
  await panel.click(viewButton());
  await panel.click(panel.document.querySelector('.menu-item[role="menuitemcheckbox"]'));
  await settle();
  assert.ok(!viewButton().classList.contains('has-dot'));
});

test('view menu: Changes and Bookmarks show the dot while their switch is on', async () => {
  const dot = (scope: string): boolean =>
    panel.document.querySelector(`${scope} .list-tools button[aria-label="View"]`)!.classList.contains('has-dot');
  await tab('Changes');
  assert.equal(dot('.pane-repo'), false);
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Only bookmarked');
  assert.equal(dot('.pane-repo'), true);
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Only bookmarked');
  assert.equal(dot('.pane-repo'), false);
  await tab('Bookmarks');
  await switchView(panel, panel.document.querySelector('.pane-bookmarks')!, 'Only with changes');
  assert.equal(dot('.pane-bookmarks'), true);
  await switchView(panel, panel.document.querySelector('.pane-bookmarks')!, 'Only with changes');
  assert.equal(dot('.pane-bookmarks'), false);
});

test('list toolbar: Explorer has no action button after the view menu', () => {
  assert.deepEqual([...tools().children].map(slot), ['search', 'sort', 'view']);
});

// The pane is drawn again after a switch: a reference kept from before would point at a removed element.
const repoPane = (): Element => panel.document.querySelector('.pane-repo')!;

test('changes: the list has no file count heading and no flat/tree button of its own', async () => {
  await tab('Changes');
  assert.ok(![...repoPane().querySelectorAll('b')].some((b) => /^\d+ files?$/.test(b.textContent ?? '')));
  assert.ok(repoPane().querySelector('button[aria-label="Tree by folder"], button[aria-label="Flat list"]') === null);
});

test('view menu: the tree item is checked exactly when the list is a tree, and sets no dot', async () => {
  await tab('Changes');
  for (const on of [true, false, true]) {
    await setView(panel, repoPane(), 'Tree by folder', on);
    await settle();
    assert.equal(await viewChecked(panel, repoPane(), 'Tree by folder'), on);
    assert.ok(!repoPane().querySelector('.list-tools button[aria-label="View"]')!.classList.contains('has-dot'));
  }
});

test('view menu: the bookmark item toggles the repo folder bookmark, apart from the switches', async () => {
  await panel.click(viewButton());
  assert.ok(panel.document.querySelector('.menu .menu-sep'), 'a separator sits between the switches and the item');
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  for (const on of [true, false]) {
    await setView(panel, repoPane(), 'Bookmark the repo folder', on);
    await settle();
    assert.equal(await viewChecked(panel, repoPane(), 'Bookmark the repo folder'), on);
    assert.ok(!viewButton().classList.contains('has-dot'));
  }
});
