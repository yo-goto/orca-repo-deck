import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const PATHS = ['README.md', 'src/app.ts'];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: [], total: 0 }),
    'repo.tree': (input) => ({
      paths: PATHS,
      dirs: [],
      ignored: (input as { showIgnored: boolean }).showIgnored ? ['.env', 'build/'] : [],
      total: PATHS.length,
    }),
  });
});
beforeEach(async () => {
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Explorer"]'));
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const menuButton = (): Element => panel.document.querySelector('.pane-repo .list-tools button[aria-label="View"]')!;
const item = (): Element => panel.document.querySelector('.menu-item[role="menuitemcheckbox"]')!;
const names = (): (string | null | undefined)[] =>
  [...panel.document.querySelectorAll('.pane-repo .row .fname')].map((e) => e.textContent);
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
/** Opens the View menu and presses its only item. */
const pressItem = async (): Promise<void> => {
  await panel.click(menuButton());
  await panel.click(item());
  await settle();
};

test('explorer: the ignored switch of the view menu shows and hides ignored entries without a reload', async () => {
  assert.ok(!names().includes('.env'), 'the setting is off: nothing ignored is listed');
  await pressItem();
  const asked = panel.requests('repo.tree');
  assert.ok(asked.length > 0, 'the list is read again');
  assert.ok(asked.every((r) => (r as { showIgnored: boolean }).showIgnored === true));
  assert.ok(names().includes('.env'));
  await pressItem();
  assert.ok(!names().includes('.env'));
});

test('explorer: the view menu is an icon-only button whose item says what it switches and is checked while on', async () => {
  const button = menuButton();
  assert.equal(button.textContent?.trim(), '');
  assert.equal(button.getAttribute('aria-haspopup'), 'menu');
  await panel.click(button);
  assert.equal(item().textContent?.replace('✓', '').trim(), 'Show ignored files');
  assert.equal(item().getAttribute('aria-checked'), 'false');
  await panel.click(item());
  await settle();
  await panel.click(menuButton());
  assert.equal(item().getAttribute('aria-checked'), 'true');
  await panel.click(item());
  await settle();
});

test('explorer: the button is saved, so it keeps its state when the panel starts again', async () => {
  await pressItem();
  assert.equal(panel.storage.get('showIgnored'), true);
  await pressItem();
  assert.equal(panel.storage.get('showIgnored'), false);
});
