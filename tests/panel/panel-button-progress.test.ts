import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { RepoStatus } from '../../src/protocol/protocol';

import { STYLE } from '../../src/panel/style';
import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const scan = SCENARIOS.changes.handlers['repos.list']!(undefined);

type Gate = { wait: Promise<void>; open: () => void };
const gate = (): Gate => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
};
const later = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

let listing = async (): Promise<{ repos: readonly RepoStatus[] }> => ({ repos: scan.repos });
let statusGate: Gate | undefined;
let rescanGate: Gate | undefined;
let panel: MountedPanel;

beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': async () => ({ ...scan, pending: [], ...(await listing()) }),
    'repos.rescan': async (input) => {
      await rescanGate?.wait;
      const folder = (input as { folder: string }).folder;
      return { repos: scan.repos.filter((r) => r.path.startsWith(`${folder}/`)), skipped: [] };
    },
    'repo.status': async (input) => {
      await statusGate?.wait;
      return scan.repos.find((r) => r.path === (input as { path: string }).path)!;
    },
  });
});
afterAll(() => panel.close());
beforeEach(async () => {
  listing = async () => ({ repos: scan.repos });
  statusGate = undefined;
  rescanGate = undefined;
  await panel.pick('api');
  panel.calls.length = 0;
  await later(1100); // an outcome still on show from the test before
});

const button = (label: string): Element | null => panel.document.querySelector(`button[aria-label="${label}"]`);
const refreshAll = (): Element | null => button('Refresh all repos');
const state = (el: Element | null): string =>
  el === null ? 'missing' : [...el.classList].filter((c) => c !== 'btn' && c !== 'ico-btn').join(' ');
// The skipped repos of this scenario have a notice of their own: the one that is dismissed by a click has a title.
const noticeEl = (): Element | null => panel.document.querySelector('.notice.warn[title]');
const notice = (): string => noticeEl()?.textContent ?? '';

test('panel: the Refresh button is busy until the scan and its statuses are read', async () => {
  const hold = gate();
  listing = async () => {
    await hold.wait;
    return { repos: scan.repos };
  };
  const pressed = panel.click(refreshAll());
  await later(30);
  assert.equal(refreshAll()?.getAttribute('aria-busy'), 'true');
  assert.equal(state(refreshAll()), 'busy');
  hold.open();
  await pressed;
  await later(30);
  assert.equal(refreshAll()?.getAttribute('aria-busy'), null);
});

test('panel: the Refresh button shows a check after a scan, and goes back to the icon', async () => {
  await panel.click(refreshAll());
  await later(30);
  assert.equal(state(refreshAll()), 'done-ok');
  await later(1100);
  assert.equal(state(refreshAll()), '');
});

test('panel: a failed scan marks the Refresh button as failed', async () => {
  listing = async () => {
    throw new Error('worker exploded');
  };
  await panel.click(refreshAll());
  await later(30);
  assert.equal(state(refreshAll()), 'done-failed');
});

test('panel: pressing Refresh again while it runs keeps one busy state until the last run ends', async () => {
  const holds = [gate(), gate()];
  let runs = 0;
  listing = async () => {
    await holds[runs++]?.wait;
    return { repos: scan.repos };
  };
  void panel.click(refreshAll());
  await later(30);
  void panel.click(refreshAll());
  await later(30);
  holds[0]!.open();
  await later(60);
  assert.equal(state(refreshAll()), 'busy', 'the second run is still going');
  holds[1]!.open();
  await later(60);
  assert.equal(state(refreshAll()), 'done-ok');
  assert.equal(runs, 2);
});

test('panel: the Refresh buttons of a repo and of the whole list are busy on their own', async () => {
  statusGate = gate();
  void panel.click(button('Refresh this repo'));
  await later(30);
  assert.equal(state(button('Refresh this repo')), 'busy');
  assert.equal(state(refreshAll()), '');
  statusGate.open();
  await later(60);
  assert.equal(state(button('Refresh this repo')), 'done-ok');
});

test('panel: the header says what changed after a scan, and says nothing when nothing did', async () => {
  await panel.click(refreshAll());
  await later(30);
  assert.equal(notice(), '');
  listing = async () => ({
    repos: scan.repos.map((r) => (r.error === undefined && r.name === 'api' ? { ...r, staged: r.staged + 3 } : r)),
  });
  await panel.click(refreshAll());
  await later(30);
  assert.equal(notice(), 'Refreshed: 1 changed');
});

test('panel: a scan with a repo that became unreadable leaves its message until it is dismissed', async () => {
  listing = async () => ({
    repos: scan.repos.map((r) => (r.name === 'api' ? { name: r.name, path: r.path, error: 'fatal: bad object' } : r)),
  });
  await panel.click(refreshAll());
  await later(30);
  assert.equal(notice(), 'Refreshed: 1 changed · 1 could not be read');
  assert.equal(state(refreshAll()), 'done-failed');
  await later(100);
  assert.equal(notice(), 'Refreshed: 1 changed · 1 could not be read');
  await panel.click(noticeEl());
  assert.equal(notice(), '');
});

test('panel: with reduced motion the busy button stops turning and shows still dots', () => {
  assert.match(
    STYLE,
    /@media \(prefers-reduced-motion: reduce\) \{ \.ico-btn\.busy \.ico-turn \{ display:none \} \.ico-btn\.busy \.ico-still \{ display:inline-flex \} \}/,
  );
  assert.match(STYLE, /\.ico-btn\.busy \.ico-still \{ display:none \}/);
});

const folderRefresh = (): HTMLElement | null =>
  [...panel.document.querySelectorAll('.pane-repos summary')]
    .find((s) => s.querySelector('.stitle')?.textContent === 'packages')
    ?.querySelector<HTMLElement>('button[aria-label="Refresh this folder"]') ?? null;
const opacityOf = (el: HTMLElement | null): string => panel.document.defaultView!.getComputedStyle(el!).opacity;

test('panel: a folder Refresh button stays visible without hover while busy and until its finished mark goes', async () => {
  assert.equal(opacityOf(folderRefresh()), '0', 'hidden while idle and not hovered');
  rescanGate = gate();
  const pressed = panel.click(folderRefresh());
  await later(30);
  assert.equal(state(folderRefresh()).includes('busy'), true);
  assert.equal(opacityOf(folderRefresh()), '1');
  rescanGate.open();
  await pressed;
  await later(30);
  assert.equal(state(folderRefresh()).includes('done-ok'), true);
  assert.equal(opacityOf(folderRefresh()), '1');
});

test('panel: a folder Refresh button hides again without hover once it is idle', async () => {
  await panel.click(folderRefresh());
  await later(1100);
  assert.equal(state(folderRefresh()).includes('done'), false);
  assert.equal(opacityOf(folderRefresh()), '0');
});
