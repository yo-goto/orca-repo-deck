import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { ROOT } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const FILE = 'src/deep/er/target.ts';
const REPO = `${ROOT}/api`;
const TREE = { paths: ['README.md', FILE, 'src/other.ts'], dirs: [], ignored: [], total: 3 };

let panel: MountedPanel;
let waiting: { repoPath: string; file: string } | undefined;
const scrolled: string[] = [];

beforeAll(async () => {
  waiting = { repoPath: REPO, file: FILE };
  // happy-dom shares its element classes between windows, so this reaches the window of the panel.
  new Window().HTMLElement.prototype.scrollIntoView = function () {
    scrolled.push(this.getAttribute('data-key') ?? '');
  };
  panel = await mountPanel(Window, 'changes', {
    'repo.tree': () => TREE,
    'explorer.take': () => {
      const target = waiting;
      waiting = undefined;
      return target ? { target } : {};
    },
  });
});
beforeEach(async () => {
  await panel.setShown(true);
  scrolled.length = 0;
});
afterAll(() => panel.close());

const request = async (repoPath: string, file: string): Promise<void> => {
  waiting = { repoPath, file };
  panel.post('explorer.requested');
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const key = JSON.stringify([REPO, FILE]);
const row = (): Element | null =>
  [...panel.document.querySelectorAll('.pane-repo .row')].find((r) => r.getAttribute('data-key') === `file:${key}`) ??
  null;
const tab = (): string | null | undefined => panel.document.querySelector('.tab.on')?.getAttribute('data-tab');
const folderOpen = (): boolean => row()?.closest('details')?.open === true;

test('panel: a file asked for before the panel opened is shown when it loads', () => {
  assert.equal(tab(), 'explorer');
  assert.equal(folderOpen(), true);
  assert.equal(row()?.classList.contains('cur'), true);
});

test('panel: reveal opens the parent folders and shows the file in Explorer', async () => {
  await panel.pick('web');
  await panel.click(panel.document.querySelector('.tab[data-tab="changes"]'));
  await request(REPO, FILE);
  assert.equal(tab(), 'explorer');
  assert.match(panel.document.querySelector('.pane-repo .pane-path')?.textContent ?? '', /api/);
  assert.equal(folderOpen(), true);
  assert.equal(row()?.classList.contains('cur'), true);
  assert.equal(scrolled.at(-1), `file:${key}`);
});

test('panel: reveal clears the filter that would hide the file', async () => {
  await panel.pick('api');
  await panel.click(panel.document.querySelector('.tab[data-tab="explorer"]'));
  await panel.type(panel.document.querySelector('.pane-repo input[type="search"]'), 'README');
  assert.equal(row() === null, true);
  await request(REPO, FILE);
  assert.equal(folderOpen(), true);
});

test('panel: a hidden panel scrolls to the file when it is shown', async () => {
  await panel.setShown(false);
  await request(REPO, FILE);
  assert.deepEqual(scrolled, []);
  await panel.setShown(true);
  assert.equal(scrolled.at(-1), `file:${key}`);
});

test('panel: reveal says when the repo or the file is not listed', async () => {
  await request(REPO, 'gone.ts');
  assert.match(panel.document.body.textContent ?? '', /gone\.ts is not in the Explorer list/);
  await request('/w/nowhere', FILE);
  assert.match(panel.document.body.textContent ?? '', /does not list \/w\/nowhere/);
});
