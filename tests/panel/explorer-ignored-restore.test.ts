import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';
import { switchView } from './view-menu';

let panel: MountedPanel;
beforeAll(async () => {
  // The button was switched off before: the setting, on, only decides until then.
  Object.assign(SCENARIOS.bookmarks.storage, { showIgnored: false });
  panel = await mountPanel(
    Window,
    'bookmarks',
    {
      'repo.files': () => ({ files: [], total: 0 }),
      'repo.tree': (input) => ({
        paths: ['README.md'],
        dirs: [],
        ignored: (input as { showIgnored: boolean }).showIgnored ? ['.env'] : [],
        total: 1,
      }),
    },
    { showIgnored: 'on' },
  );
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Explorer"]'));
});
afterAll(() => panel.close());

const names = (): (string | null | undefined)[] =>
  [...panel.document.querySelectorAll('.pane-repo .row .fname')].map((e) => e.textContent);
const view = (): Element => panel.document.querySelector('.pane-repo .list-tools button[aria-label="View"]')!;

test('explorer: the saved state of the button beats the setting from the start, and a dot says they differ', async () => {
  assert.ok(!names().includes('.env'), 'saved off, setting on: nothing ignored is listed');
  assert.ok(view().classList.contains('has-dot'));
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Show ignored files');
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  assert.ok(names().includes('.env'));
  assert.ok(!view().classList.contains('has-dot'), 'on again is what the setting says: no dot');
});
