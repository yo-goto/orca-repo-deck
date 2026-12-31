import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { mountPanel, type MountedPanel } from './panel-harness';

const REVOKED: Revocation = { scope: 'repo', path: '/Users/dev/old-experiment' };
const UNREADABLE = { ok: false, error: 'invalid revoked trust setting' };

let outcome: unknown = UNREADABLE;

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', { 'trust.revocations': () => outcome });
});
afterAll(() => panel.close());

const button = (): HTMLElement | null => panel.document.querySelector('button[aria-label^="Untrusted"]');
const names = (): (string | undefined)[] =>
  [...panel.document.querySelectorAll('.untrusted-row .untrusted-name')].map((n) => n.textContent);
const alert = (): string | undefined => panel.document.querySelector('[role="alert"]')?.textContent;
// The refresh button is in the Repositories pane, which the open list replaces: close the list around the press.
const rescan = async (): Promise<void> => {
  await panel.click(button());
  await panel.click(panel.document.querySelector('button[aria-label="Refresh all repos"]'));
  await panel.click(button());
};

test('panel: rules that cannot be read give a marked button, and the list says why instead of looking empty', async () => {
  assert.equal(button()?.textContent, '!');
  assert.equal(button()?.getAttribute('aria-label'), 'Untrusted: the revocation rules cannot be read');
  await panel.click(button());
  assert.equal(alert(), 'invalid revoked trust setting');
  assert.deepEqual(names(), []);
});

test('panel: once the rules can be read, the list shows them and the reason is gone', async () => {
  outcome = { ok: true, rules: [REVOKED] };
  await rescan();
  assert.equal(button()?.textContent, '1');
  assert.equal(alert(), undefined);
  assert.deepEqual(names(), ['old-experiment']);
});

test('panel: the rules read before stay listed when a later read fails', async () => {
  outcome = UNREADABLE;
  await rescan();
  assert.equal(button()?.textContent, '1');
  assert.deepEqual(names(), ['old-experiment']);
});
