import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import type { WriteOutcome } from '../../src/protocol/protocol';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
let offered: readonly { name: string }[] = [{ name: 'Vault' }, { name: 'VS Code' }];
let answer: WriteOutcome = { ok: true };

beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'app.list': () => ({ apps: offered }),
    'app.open': () => answer,
  });
});
afterAll(() => panel.close());

const doc = () => panel.document;
const items = (): string[] => [...doc().querySelectorAll('.menu-item')].map((b) => b.textContent ?? '');
const item = (label: string): Element | null =>
  [...doc().querySelectorAll('.menu-item')].find((b) => b.textContent === label) ?? null;
const repoRow = (name: string): Element | undefined =>
  [...doc().querySelectorAll('.row.repo')].find((r) => r.querySelector('.fname')?.textContent === name);
const openActions = async (name: string): Promise<void> => {
  panel.calls.length = 0;
  await panel.click(repoRow(name)?.querySelector('[aria-label="Repository actions"]') ?? null);
};

test('panel: the repository menu lists the offered apps above the other actions', async () => {
  await openActions('web');
  assert.deepEqual(items().slice(0, 2), ['Open in Vault', 'Open in VS Code']);
  assert.ok(items().includes('Untrust…'));
  assert.deepEqual(panel.requests('app.list'), [{ path: '/Users/dev/work/web' }]);
});

test('panel: choosing an app opens that repository with it and closes the menu', async () => {
  await openActions('web');
  await panel.click(item('Open in VS Code'));
  assert.deepEqual(panel.requests('app.open'), [{ path: '/Users/dev/work/web', name: 'VS Code' }]);
  assert.equal(doc().querySelector('.menu-item') === null, true);
});

test('panel: no offered app adds no item', async () => {
  offered = [];
  await openActions('web');
  assert.equal(
    items().some((l) => l.startsWith('Open in')),
    false,
  );
  offered = [{ name: 'Vault' }, { name: 'VS Code' }];
  await panel.click(item('Untrust…'));
});

test('panel: more than four apps are grouped under one Open in item', async () => {
  offered = ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name }));
  await openActions('web');
  assert.equal(
    items().some((l) => l.startsWith('Open in ')),
    false,
  );
  await panel.click(item('Open in…'));
  assert.deepEqual(items().slice(0, 5), ['A', 'B', 'C', 'D', 'E']);
  offered = [{ name: 'Vault' }, { name: 'VS Code' }];
});

test('panel: a failed launch shows the error', async () => {
  answer = { ok: false, error: 'Unable to find application named Zed' };
  await openActions('web');
  await panel.click(item('Open in VS Code'));
  assert.match(doc().body.textContent ?? '', /Open in VS Code: Unable to find application named Zed/);
  answer = { ok: true };
});
