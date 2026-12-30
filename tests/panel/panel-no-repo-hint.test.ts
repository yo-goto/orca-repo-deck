import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'pane-order-no-repo');
});
afterAll(() => panel.close());

const text = (): string => panel.document.body.textContent ?? '';

test('panel: no hint is shown when no repo is selected', async () => {
  assert.ok(panel.document.querySelector('.row.repo'));
  assert.ok(!/Select a repo/.test(text()));
  assert.ok(panel.document.querySelector('.pick-hint') === null);
  const toggle = panel.document.querySelector('.pane-repos .pane-toggle');
  assert.ok(toggle);
  await panel.click(toggle);
  assert.ok(panel.document.querySelector('.row.repo') === null);
  assert.ok(!/Select a repo/.test(text()));
  assert.ok(panel.document.querySelector('.pick-hint') === null);
});
