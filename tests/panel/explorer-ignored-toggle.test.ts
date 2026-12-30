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

const toggle = (): Element => panel.document.querySelector('.list-tools button[aria-label$="ignored files"]')!;
const names = (): (string | null | undefined)[] =>
  [...panel.document.querySelectorAll('.pane-repo .row .fname')].map((e) => e.textContent);
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

test('explorer: the ignored toggle shows and hides ignored entries without a reload', async () => {
  assert.ok(!names().includes('.env'), 'the setting is off: nothing ignored is listed');
  await panel.click(toggle());
  await settle();
  const asked = panel.requests('repo.tree');
  assert.ok(asked.length > 0, 'the list is read again');
  assert.ok(asked.every((r) => (r as { showIgnored: boolean }).showIgnored === true));
  assert.ok(names().includes('.env'));
  await panel.click(toggle());
  await settle();
  assert.ok(!names().includes('.env'));
});

test('explorer: the ignored toggle is icon-only with a state-aware label and aria-pressed', async () => {
  const off = toggle();
  assert.equal(off.textContent?.trim(), '');
  assert.equal(off.getAttribute('aria-pressed'), 'false');
  assert.equal(off.getAttribute('aria-label'), 'Show ignored files');
  assert.equal(off.getAttribute('title'), 'Show ignored files');
  await panel.click(off);
  await settle();
  const on = toggle();
  assert.equal(on.getAttribute('aria-pressed'), 'true');
  assert.equal(on.getAttribute('aria-label'), 'Hide ignored files');
  await panel.click(on);
  await settle();
});

test('explorer: the button is saved, so it keeps its state when the panel starts again', async () => {
  await panel.click(toggle());
  await settle();
  assert.equal(panel.storage.get('showIgnored'), true);
  await panel.click(toggle());
  await settle();
  assert.equal(panel.storage.get('showIgnored'), false);
});
