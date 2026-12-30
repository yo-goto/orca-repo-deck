import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

// The limit of DESIGN.md, "List toolbar": the three slots, then a few actions.
const MAX_ACTIONS = 2;

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: [{ path: 'README.md', statusLetter: 'M', changeGroup: 'unstaged' }], total: 1 }),
  });
  await panel.pick('api');
});
afterAll(() => panel.close());

const slotOf = (el: Element): 'search' | 'sort' | 'view' | 'action' => {
  if (el.classList.contains('search-box')) return 'search';
  if (el.classList.contains('sort-control')) return 'sort';
  if (el.getAttribute('aria-label') === 'View') return 'view';
  return 'action';
};

const bars = (): Element[] => [
  ...panel.document.querySelectorAll('.pane-repo .list-tools, .pane-bookmarks .list-tools'),
];

for (const tab of ['Explorer', 'Bookmarks', 'Changes']) {
  test(`panel: the list toolbar of ${tab} has one search box, one sort, one view menu and at most two actions`, async () => {
    await panel.click(panel.document.querySelector(`button.tab[aria-label="${tab}"]`));
    assert.ok(bars().length > 0, 'the tab has a toolbar');
    for (const bar of bars()) {
      const slots = [...bar.children].map(slotOf);
      for (const slot of ['search', 'sort', 'view'] as const)
        assert.equal(slots.filter((s) => s === slot).length, 1, `one ${slot}`);
      assert.ok(slots.filter((s) => s === 'action').length <= MAX_ACTIONS, `${slots.join(', ')}`);
    }
  });
}
