import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const ITEM = 'Show in Details';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks-pane', {
    'repo.tree': () => {
      const paths = ['package.json', 'README.md', 'docs/auth.md', 'src/auth/session.ts'];
      return { paths, dirs: [], ignored: [], total: paths.length };
    },
    'repo.files': () => ({ files: [], total: 0 }),
  });
});
beforeEach(async () => {
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  await panel.pick('api');
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Changes"]'));
});
afterAll(() => panel.close());

const title = (d: Element): string => d.querySelector(':scope > summary .stitle')?.textContent ?? '';
const heading = (name: string): Element =>
  [...panel.document.querySelectorAll('.pane-bookmarks > .pane-body > .list > details')].find(
    (d) => title(d) === name,
  )!;
const rowIn = (within: Element, name: string): Element =>
  [...within.querySelectorAll('.row')].find((r) => r.querySelector('.fname')?.textContent === name)!;
const details = (): Element => panel.document.querySelector('.pane-repo > .pane-body')!;
const menuItems = async (el: Element): Promise<HTMLElement[]> => {
  const MouseEvent = panel.document.defaultView!.MouseEvent;
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }));
  await new Promise((r) => setTimeout(r, 0));
  return [...panel.document.querySelectorAll<HTMLElement>('.menu-item')];
};
const show = async (el: Element): Promise<void> => {
  await panel.click((await menuItems(el)).find((b) => b.textContent === ITEM) ?? null);
};
const selected = (): string | null | undefined => panel.document.querySelector('.row.repo.cur .fname')?.textContent;
const tabOn = (): string | null | undefined =>
  panel.document.querySelector('.pane-repo .tab.on')?.getAttribute('aria-label');

test('show in details: a file of another repo is pointed out in its Explorer tab', async () => {
  await show(rowIn(heading('infra'), 'README.md'));
  assert.equal(selected(), 'infra');
  assert.equal(tabOn(), 'Explorer');
  assert.equal(rowIn(details(), 'README.md').classList.contains('cur'), true);
});

test('show in details: a folder is opened and pointed out', async () => {
  await show(heading('docs').querySelector('.tree details.dir > summary')!);
  assert.equal(selected(), 'docs');
  assert.equal(tabOn(), 'Explorer');
  const folder = [...details().querySelectorAll<HTMLDetailsElement>('details.dir')].find((d) => title(d) === 'docs')!;
  assert.equal(folder.open, true);
  assert.equal(folder.querySelector(':scope > summary')!.classList.contains('cur'), true);
});

test('show in details: the rows of the Bookmarks tab offer it, those of Explorer do not', async () => {
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Bookmarks"]'));
  await show(rowIn(details(), 'README.md'));
  assert.equal(tabOn(), 'Explorer');
  const labels = (await menuItems(rowIn(details(), 'README.md'))).map((b) => b.textContent);
  assert.equal(labels.includes(ITEM), false);
});
