import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import type { SkippedRepo } from '../../src/protocol/protocol';
import type { Revocation } from '../../src/protocol/trust';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const REVOKED: Revocation = { scope: 'repo', path: '/Users/dev/old-experiment' };
const OTHER_SKIPS: readonly SkippedRepo[] = [
  { name: 'vendor-sdk', path: '/Users/dev/vendor-sdk', reason: 'outside-trusted', detail: '' },
  { name: 'risky', path: '/Users/dev/risky', reason: 'risky-config', detail: 'core.fsmonitor' },
  { name: 'broken', path: '/Users/dev/broken', reason: 'bad-git', detail: '' },
  { name: 'elsewhere', path: '/Users/dev/elsewhere', reason: 'gitdir-outside', detail: '/tmp/git' },
  { name: 'unreadable', path: '/Users/dev/unreadable', reason: 'config-error', detail: 'bad value' },
];

let rules: Revocation[] = [];
const scan = SCENARIOS.changes.handlers['repos.list']!(undefined);

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': () => ({
      ...scan,
      skipped: [
        ...OTHER_SKIPS,
        ...rules.map((r) => ({
          name: 'old-experiment',
          path: r.path,
          reason: 'trust-revoked' as const,
          detail: r.path,
          revocation: r,
        })),
      ],
    }),
    'trust.revocations': () => ({ ok: true, rules }),
  });
});
afterAll(() => panel.close());

const button = (): HTMLElement | null => panel.document.querySelector('button[aria-label^="Untrusted"]');
const list = (): string => panel.document.querySelector('.pane-untrusted')?.textContent ?? '';
const rescan = (): Promise<void> => panel.click(panel.document.querySelector('button[aria-label="Refresh all repos"]'));

test('panel: skipped repos without a revocation rule give no Untrusted button', () => {
  assert.ok(panel.document.querySelector('.notice.warn') !== null);
  assert.ok(button() === null);
});

test('panel: the Untrusted list shows the revoked repo and none of the other skipped repos', async () => {
  rules = [REVOKED];
  await rescan();
  await panel.click(button());
  assert.match(list(), /old-experiment/);
  for (const { name } of OTHER_SKIPS) assert.equal(list().includes(name), false, name);
  assert.equal(panel.document.querySelectorAll('.untrusted-row').length, 1);
});
