import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { RepoStatus, SkippedRepo } from '../../src/protocol/protocol';

import { ROOT, SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

type Rescan = { repos: RepoStatus[]; skipped: SkippedRepo[] };
let panel: MountedPanel;
let answer: (folder: string) => Rescan;
const scenario = SCENARIOS.changes.handlers['repos.list']!(undefined);
const added = (folder: string): RepoStatus => {
  const base = scenario.repos.find((r) => r.name === 'packages/ui')!;
  return { ...base, name: 'packages/new-worktree', path: `${folder}/new-worktree` };
};

beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.rescan': (input) => answer((input as { folder: string }).folder),
  });
});
afterAll(() => panel.close());
beforeEach(() => {
  answer = (folder) => ({
    repos: [...scenario.repos.filter((r) => r.path.startsWith(`${folder}/`)), added(folder)],
    skipped: [],
  });
  panel.calls.length = 0;
});

const folderRow = (name: string): Element | undefined =>
  [...panel.document.querySelectorAll('.pane-repos summary')].find(
    (s) => s.querySelector('.stitle')?.textContent === name,
  );
const refreshButton = (name: string): Element | null =>
  folderRow(name)?.querySelector('button[aria-label="Refresh this folder"]') ?? null;
const listed = (): string[] => [...panel.document.querySelectorAll('.row.repo .fname')].map((e) => e.textContent ?? '');

test('panel: Refresh on a folder heading rescans that folder alone and lists the worktree it found', async () => {
  const outside = listed().filter((n) => !n.endsWith('ui'));
  assert.ok(!listed().includes('new-worktree'));
  await panel.click(refreshButton('packages'));
  assert.deepEqual(panel.requests('repos.rescan'), [{ folder: `${ROOT}/packages` }]);
  assert.deepEqual(panel.requests('repos.list'), []);
  assert.ok(listed().includes('new-worktree'));
  for (const name of outside) assert.ok(listed().includes(name), `${name} is still listed`);
});

test('panel: a failed folder rescan falls back to rescanning everything', async () => {
  answer = () => {
    throw new Error('worker exploded');
  };
  await panel.click(refreshButton('packages'));
  assert.equal(panel.requests('repos.list').length, 1);
});
