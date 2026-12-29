import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { RepoStatus } from '../../src/protocol/protocol';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const scan = SCENARIOS.changes.handlers['repos.list']!(undefined);
const api = scan.repos.find((r) => r.name === 'api')!;
const web = scan.repos.find((r) => r.name === 'web')!;
const fresh: RepoStatus = { name: 'brand-new', path: `${web.path}-new`, error: 'not read well' };

let answer: (paths: readonly string[]) => Promise<RepoStatus[]>;
let panel: MountedPanel;
let listed: { repos: RepoStatus[]; pending: string[] };

beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': () => ({ ...scan, ...listed }),
    'repo.statuses': async (input) => ({ statuses: await answer((input as { paths: string[] }).paths) }),
  });
});
afterAll(() => panel.close());
beforeEach(() => {
  listed = { repos: scan.repos.filter((r) => r.path !== web.path), pending: [fresh.path, api.path] };
  answer = async (paths) =>
    paths.map((path) => (path === fresh.path ? fresh : scan.repos.find((r) => r.path === path)!));
  panel.calls.length = 0;
});

const rows = (): string[] => [...panel.document.querySelectorAll('.row.repo .fname')].map((e) => e.textContent ?? '');
const spinning = (): number => panel.document.querySelectorAll('.row.repo .spin').length;
const refresh = (): Promise<void> =>
  panel.click(panel.document.querySelector('button[aria-label="Refresh all repos"]'));

test('panel: Refresh lists the repos of the scan before any status is read, and marks the rows being read', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  answer = async (paths) => {
    await gate;
    return paths.map((path) => (path === fresh.path ? fresh : scan.repos.find((r) => r.path === path)!));
  };

  await refresh();
  assert.deepEqual(panel.requests('repos.list'), [{ defer: true }]);
  assert.ok(rows().includes('api'));
  assert.ok(!rows().includes('web'), 'a repo gone from the scan is no longer listed');
  assert.ok(!rows().includes('brand-new'), 'a repo with no status yet is not listed');
  assert.ok(spinning() > 0, 'the row of a repo being read is marked');
  assert.deepEqual(panel.requests('statusBar.refresh'), []);

  release();
  await refresh();
});

test('panel: each status read fills the list, and the status bar is asked once when all are read', async () => {
  await refresh();
  assert.ok(rows().includes('brand-new'));
  assert.equal(spinning(), 0);
  assert.deepEqual(panel.requests('repo.statuses'), [{ paths: [fresh.path, api.path] }]);
  assert.deepEqual(panel.requests('repo.status'), []);
  assert.equal(panel.requests('statusBar.refresh').length, 1);
});

test('panel: a status that cannot be read leaves the row as it was and unmarked', async () => {
  answer = async () => {
    throw new Error('worker timed out');
  };
  await refresh();
  assert.ok(rows().includes('api'));
  assert.equal(spinning(), 0);
});
