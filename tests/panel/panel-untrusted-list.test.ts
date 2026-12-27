import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const OLD: Revocation = { scope: 'repo', path: '/Users/dev/old-experiment' };
const VENDOR: Revocation = { scope: 'tree', path: '/Users/dev/vendor' };
const APP: Revocation = {
  scope: 'repository',
  path: '/Users/dev/sample-app',
  commonDir: '/Users/dev/sample-app/.git',
  worktrees: ['/Users/dev/sample-app', '/tmp/sample-app-hotfix'],
};

let rules: Revocation[] = [OLD, VENDOR, APP];
const scan = SCENARIOS.changes.handlers['repos.list']!(undefined);
const skipped = [
  { name: 'old-experiment', path: OLD.path, reason: 'trust-revoked' as const, detail: OLD.path, revocation: OLD },
];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': () => ({ ...scan, skipped }),
    'trust.revocations': () => ({ ok: true, rules }),
    'trust.add': (input) => {
      const { restore } = input as { restore: Revocation };
      rules = rules.filter((r) => r.scope !== restore.scope || r.path !== restore.path);
      return { ok: true };
    },
  });
});
afterAll(() => panel.close());

const button = (): HTMLElement | null => panel.document.querySelector('button[aria-label^="Untrusted"]');
const rows = (): HTMLElement[] => [...panel.document.querySelectorAll<HTMLElement>('.untrusted-row')];
const names = (): (string | undefined)[] => rows().map((r) => r.querySelector('.untrusted-name')?.textContent);
const panes = (): Element | null => panel.document.querySelector('[data-pane]');

test('panel: the header button shows the rule count only while rules exist', () => {
  assert.ok(button() !== null);
  assert.match(button()?.textContent ?? '', /3/);
});

test('panel: the list opens after the skipped notice is dismissed', async () => {
  await panel.click(panel.document.querySelector('.notice.warn button[aria-label="Dismiss"]'));
  assert.ok(panel.document.querySelector('.notice.warn') === null);
  await panel.click(button());
  assert.deepEqual(names(), ['old-experiment', 'vendor', 'sample-app']);
});

test('panel: the button toggles the list in place of the panes', async () => {
  assert.ok(panes() === null);
  assert.ok(panel.document.querySelector('.header') !== null);
  await panel.click(button());
  assert.equal(rows().length, 0);
  assert.ok(panes() !== null);
  await panel.click(button());
  assert.equal(rows().length, 3);
});

test('panel: a repository rule lists its worktrees inside the row', () => {
  const [, , app] = rows();
  const text = app?.textContent ?? '';
  for (const path of [APP.commonDir, ...(APP.worktrees ?? [])]) assert.ok(text.includes(path ?? ''), path);
  const plain = rows()[0]?.textContent ?? '';
  assert.equal(plain.includes('/tmp/sample-app-hotfix'), false);
});

test("panel: trust again removes only that rule's row", async () => {
  const first = rows()[0]?.querySelector('.trust-btn');
  await panel.click(first ?? null);
  await panel.click(
    [...panel.document.querySelectorAll('button')].find((b) => b.textContent === 'Trust again') ?? null,
  );
  assert.deepEqual(panel.requests('trust.add').at(-1), { path: OLD.path, restore: OLD });
  assert.deepEqual(names(), ['vendor', 'sample-app']);
});

test('panel: the list follows trust.changed from another panel', async () => {
  rules = [VENDOR];
  panel.post('trust.changed', { paths: [] });
  for (let n = 0; n < 30; n++) await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(names(), ['vendor']);
});

test('panel: the list closes when the last rule is gone', async () => {
  assert.ok(button() !== null);
  assert.equal(rows().length, 1);
  rules = [];
  panel.post('trust.changed', { paths: [] });
  for (let n = 0; n < 30; n++) await new Promise((r) => setTimeout(r, 0));
  assert.ok(button() === null);
  assert.equal(rows().length, 0);
  assert.ok(panes() !== null);
});
