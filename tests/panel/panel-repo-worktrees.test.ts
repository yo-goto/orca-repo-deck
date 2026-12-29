import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { RepoStatus } from '../../src/protocol/protocol';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

type Worktrees = { added: RepoStatus[]; removed: string[]; skipped: [] };
let panel: MountedPanel;
let answer: () => Worktrees;
const scenario = SCENARIOS.changes.handlers['repos.list']!(undefined);
const api = scenario.repos.find((r) => r.name === 'api')!;
const added: RepoStatus = { ...api, name: 'api-feat', path: `${api.path}-feat` };

beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', { 'repo.worktrees': () => answer() });
});
afterAll(() => panel.close());
beforeEach(async () => {
  answer = () => ({ added: [], removed: [], skipped: [] });
  await panel.pick('api');
  panel.calls.length = 0;
});

const refresh = (): Promise<void> =>
  panel.click(panel.document.querySelector('button[aria-label="Refresh this repo"]'));
const listed = (): string[] => [...panel.document.querySelectorAll('.row.repo .fname')].map((e) => e.textContent ?? '');

test('panel: Refresh in the Details header lists a worktree the selected repo gained', async () => {
  assert.ok(!listed().includes('api-feat'));
  answer = () => ({ added: [added], removed: [], skipped: [] });
  await refresh();
  assert.ok(listed().includes('api-feat'));
  assert.equal(panel.requests('repos.list').length, 0);
});

test('panel: Refresh in the Details header drops a worktree that is gone, and keeps the rest', async () => {
  assert.ok(listed().includes('ui'));
  answer = () => ({ added: [], removed: [scenario.repos.find((r) => r.name === 'packages/ui')!.path], skipped: [] });
  await refresh();
  assert.ok(!listed().includes('ui'));
  assert.ok(listed().includes('api'));
});

test('panel: Refresh in the Details header keeps the selection while the repo is still listed', async () => {
  answer = () => ({ added: [added], removed: [], skipped: [] });
  await refresh();
  assert.ok(panel.document.querySelector('.pane-repo .pane-head') !== null);
  assert.equal(panel.requests('repo.status').length, 1);
});

test('panel: a failed worktree read falls back to rescanning everything', async () => {
  answer = () => {
    throw new Error('worker exploded');
  };
  await refresh();
  assert.equal(panel.requests('repos.list').length, 1);
});
