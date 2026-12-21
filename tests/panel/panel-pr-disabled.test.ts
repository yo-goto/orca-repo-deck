import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const hasTab = (panel: MountedPanel): boolean => panel.document.querySelector('.tab[data-tab="pr"]') !== null;
const shownTab = (panel: MountedPanel): string | undefined =>
  panel.document.querySelector<HTMLElement>('.tab.on')?.dataset.tab;

test('pr: the PR tab is hidden and nothing is requested unless turned on', async () => {
  for (const settings of [{}, { pullRequests: 'off' }]) {
    const panel = await mountPanel(Window, 'prDisabled', {}, settings);
    try {
      assert.equal(hasTab(panel), false);
      await panel.pick('web');
      await panel.pick('api');
      await panel.click(panel.document.querySelector('.pane-repo button[aria-label="Refresh this repo"]'));
      assert.deepEqual(panel.requests('repo.pr'), []);
    } finally {
      await panel.close();
    }
  }
});

test('pr: falls back to another tab when the saved tab is hidden', async () => {
  const panel = await mountPanel(Window, 'prDisabled');
  try {
    assert.equal(shownTab(panel), 'changes');
    assert.ok(panel.requests('repo.files').length > 0, 'the fallback tab is loaded');
  } finally {
    await panel.close();
  }
});

test('pr: the PR tab is shown when turned on', async () => {
  const panel = await mountPanel(Window, 'pr');
  try {
    assert.equal(hasTab(panel), true);
    assert.equal(shownTab(panel), 'pr');
    assert.ok(panel.requests('repo.pr').length > 0);
  } finally {
    await panel.close();
  }
});

test('pr: the PR tab follows the setting when the panel is shown again', async () => {
  const panel = await mountPanel(Window, 'pr');
  try {
    panel.settings.pullRequests = 'off';
    await panel.setShown(false);
    await panel.setShown(true);
    assert.equal(hasTab(panel), false);
    assert.equal(shownTab(panel), 'changes');
    panel.settings.pullRequests = 'on';
    await panel.setShown(false);
    await panel.setShown(true);
    assert.equal(hasTab(panel), true);
  } finally {
    await panel.close();
  }
});

test('pr: reordering with the keyboard skips the hidden PR tab', async () => {
  const panel = await mountPanel(Window, 'prDisabled');
  try {
    const order = () => [...panel.document.querySelectorAll<HTMLElement>('.tab')].map((el) => el.dataset.tab);
    const view = panel.document.defaultView;
    assert.ok(view !== null);
    const before = order();
    panel.storage.delete('tabOrder');
    panel.document
      .querySelector('.tab[data-tab="graph"]')
      ?.dispatchEvent(new view.KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }));
    assert.deepEqual(order(), before, 'the last shown tab has nowhere to go');
    assert.equal(panel.storage.has('tabOrder'), false);
  } finally {
    await panel.close();
  }
});
