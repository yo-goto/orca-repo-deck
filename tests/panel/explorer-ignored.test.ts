import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const API = '/Users/dev/work/api';
const PATHS = ['README.md', 'src/app.ts'];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(
    Window,
    'bookmarks',
    {
      'repo.files': () => ({ files: [{ path: 'src/app.ts', statusLetter: 'M', changeGroup: 'unstaged' }], total: 1 }),
      'repo.tree': () => ({ paths: PATHS, dirs: [], ignored: ['.env', 'build/', 'src/dist/'], total: PATHS.length }),
      'repo.ignoredChildren': (input) =>
        (input as { dir: string }).dir === 'build/'
          ? { entries: ['build/out/', 'build/main.js'], truncated: true }
          : { entries: [], truncated: false },
    },
    { showIgnored: 'on' },
  );
});
beforeEach(async () => {
  await panel.pick('api');
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const body = (): Element => panel.document.querySelector('.pane-repo > .pane-body')!;
const tab = (label: string) => panel.click(panel.document.querySelector(`button.tab[aria-label="${label}"]`));
const rows = (root: ParentNode = body()): Element[] => [...root.querySelectorAll('.row')];
const row = (name: string): Element => rows().find((r) => r.querySelector('.fname')?.textContent === name)!;
const folder = (name: string): Element =>
  [...body().querySelectorAll('details.dir')].find(
    (d) => d.querySelector(':scope > summary .stitle')?.textContent === name,
  )!;
const open = async (d: Element): Promise<void> => {
  (d as HTMLDetailsElement).open = true;
  d.dispatchEvent(new panel.document.defaultView!.Event('toggle'));
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

test('explorer: an ignored file is dimmed and has no stage button', async () => {
  await tab('Explorer');
  const env = row('.env');
  assert.ok(env.querySelector('.fname.dim'), 'the name is dimmed');
  assert.equal(env.querySelectorAll('.act-btn').length, 1, 'only the bookmark button');
});

test('explorer: an ignored row is italic, dimmed, and ends with a ⊘ marker', async () => {
  await tab('Explorer');
  const env = row('.env');
  assert.ok(env.querySelector('.fname.dim.ignored'), 'the name is dimmed and italic');
  const mark = env.querySelector('.status-letter');
  assert.equal(mark?.textContent, '⊘');
  assert.equal(mark?.getAttribute('title'), 'Ignored by .gitignore');
  assert.ok(!row('README.md').querySelector('.ignored, .status-letter'), 'a listed file has neither');
  const summary = folder('build').querySelector(':scope > summary');
  assert.equal(summary?.querySelector('.status-letter')?.textContent, '⊘', 'an ignored folder has the marker too');
});

test('explorer: an ignored folder is closed, dimmed, and read only when opened', async () => {
  await tab('Explorer');
  assert.deepEqual(panel.requests('repo.ignoredChildren'), []);
  const build = folder('build');
  assert.ok(build.querySelector(':scope > summary .dim'), 'the folder name is dimmed');
  await open(build);
  assert.deepEqual(panel.requests('repo.ignoredChildren'), [{ path: API, dir: 'build/' }]);
  const names = rows(folder('build')).map((r) => r.querySelector('.fname')?.textContent);
  assert.deepEqual(names, ['main.js']);
  assert.ok(folder('build').textContent?.includes('Showing the first 2 files and folders of this folder'));
});

test('explorer: an ignored file is not dimmed when showIgnored lists nothing', async () => {
  await tab('Explorer');
  assert.ok(row('README.md').querySelector('.fname:not(.dim)'));
});

const menuLabels = async (el: Element): Promise<string[]> => {
  const MouseEvent = panel.document.defaultView!.MouseEvent;
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }));
  await new Promise((r) => setTimeout(r, 0));
  return [...panel.document.querySelectorAll('.menu-item')].map((b) => b.textContent ?? '');
};

test('explorer: only a listed ignored file offers a bookmark, not one inside an ignored folder', async () => {
  await tab('Explorer');
  await open(folder('build'));
  assert.ok((await menuLabels(row('.env'))).includes('Bookmark'));
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  const inside = await menuLabels(row('main.js'));
  assert.ok(inside.length > 0, 'the menu opened');
  assert.ok(!inside.includes('Bookmark'));
  assert.ok(!inside.includes('Remove Bookmark'));
});
