import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const API = '/Users/dev/work/api';
const LABEL = 'Open Previous Revision';
const HASH = 'abc1234abc1234abc1234abc1234abc1234abcd';

let answer: unknown;
let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'file.revision': () => answer,
    'file.diff.open': () => ({ opened: true }),
  });
});
beforeEach(async () => {
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  await panel.pick('api');
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const body = (): Element => panel.document.querySelector('.pane-repo > .pane-body')!;
const tab = (label: string) => panel.click(panel.document.querySelector(`button.tab[aria-label="${label}"]`));
const row = (name: string): Element =>
  [...body().querySelectorAll('.row')].find((i) => i.querySelector('.fname')?.textContent === name)!;
const items = (): string[] => [...panel.document.querySelectorAll('.menu .menu-item')].map((b) => b.textContent ?? '');

const rightClick = async (el: Element): Promise<void> => {
  const MouseEvent = panel.document.defaultView!.MouseEvent;
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }));
  await settle();
};
const choose = async (label: string): Promise<void> => {
  const item = [...panel.document.querySelectorAll('.menu .menu-item')].find((b) => b.textContent === label);
  await panel.click(item ?? null);
};

test('previous revision: a file of the Explorer opens the diff of the commit that last changed it', async () => {
  answer = { ok: true, hash: HASH, file: 'README.md' };
  await tab('Explorer');
  await rightClick(row('README.md'));
  await choose(LABEL);
  assert.deepEqual(panel.requests('file.revision'), [{ path: API, file: 'README.md' }]);
  assert.deepEqual(panel.requests('file.diff.open'), [
    { path: API, engine: 'plugin', file: 'README.md', changeGroup: 'unstaged', hash: HASH },
  ]);
});

test('previous revision: after a rename the diff compares with the name the file had', async () => {
  answer = { ok: true, hash: HASH, file: 'README.md', origFile: 'OLD.md' };
  await tab('Explorer');
  await rightClick(row('README.md'));
  await choose(LABEL);
  assert.deepEqual(panel.requests('file.diff.open'), [
    { path: API, engine: 'plugin', file: 'README.md', changeGroup: 'unstaged', hash: HASH, origFile: 'OLD.md' },
  ]);
});

test('previous revision: a file without history opens nothing and says why', async () => {
  answer = { ok: false, reason: 'no-history' };
  await tab('Explorer');
  await rightClick(row('README.md'));
  await choose(LABEL);
  await settle();
  assert.deepEqual(panel.requests('file.diff.open'), []);
  assert.match(panel.document.querySelector('.notice')?.textContent ?? '', /No earlier revision.*README\.md/);
});

test('previous revision: only a file has the item, not a folder', async () => {
  await tab('Explorer');
  await rightClick(row('README.md'));
  assert.ok(items().includes(LABEL));
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  const dir = [...body().querySelectorAll('details.dir')][0]!;
  await rightClick(dir.querySelector(':scope > summary')!);
  assert.ok(!items().includes(LABEL));
});
