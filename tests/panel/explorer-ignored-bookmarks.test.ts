import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';
import { switchView } from './view-menu';

const API = '/Users/dev/work/api';

let panel: MountedPanel;
beforeAll(async () => {
  Object.assign(SCENARIOS.bookmarks.storage, { bookmarks: { [API]: ['.env'] } });
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: [], total: 0 }),
    'repo.tree': (input) => ({
      paths: ['README.md'],
      dirs: [],
      ignored: (input as { showIgnored: boolean }).showIgnored ? ['.env'] : [],
      total: 1,
    }),
  });
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Explorer"]'));
});
afterAll(() => panel.close());

const pane = (): Element => panel.document.querySelector('.pane-bookmarks')!;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

test('bookmarks pane: a bookmarked ignored file is not found while ignored entries are off, and found once they are on', async () => {
  assert.ok(pane().querySelector('.row.missing'), 'off: the bookmark is kept but not found');
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Show ignored files');
  await settle();
  assert.ok(!pane().querySelector('.row.missing'), 'on: the pane read the list again and found it');
  assert.ok([...pane().querySelectorAll('.row .fname')].some((e) => e.textContent === '.env'));
});
