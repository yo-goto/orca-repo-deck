import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';
import { viewChecked } from './view-menu';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes-bookmark-filter');
});
afterAll(() => panel.close());

test('changes: the bookmark filter is kept for the next time', async () => {
  assert.equal(await viewChecked(panel, panel.document.querySelector('.pane-repo')!, 'Only bookmarked'), true);
});
