import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const API = '/Users/dev/work/api';
const REPORT = { repoPath: API, file: 'report.html' };
const PLAIN = { repoPath: API, file: 'README.md' };

const open: MountedPanel[] = [];
afterAll(async () => {
  for (const p of open) await p.close();
});

const mount = async (settings: Record<string, string> = {}): Promise<MountedPanel> => {
  const panel = await mountPanel(
    Window,
    'changes',
    {
      'file.open': () => ({ opened: true }),
      'file.render': () => ({ opened: true }),
      'repo.tree': () => ({ paths: ['README.md', 'report.html'], dirs: [], ignored: [], total: 2 }),
      'repo.files': () => ({
        files: [{ path: 'report.html', statusLetter: 'M', changeGroup: 'unstaged' }],
        total: 1,
      }),
      'repo.grep': () => ({
        files: [{ path: 'report.html', hits: [{ line: 1, text: 'token', cutStart: false, cutEnd: false }] }],
        truncated: false,
      }),
    },
    settings,
  );
  open.push(panel);
  await panel.pick('api');
  panel.calls.length = 0;
  return panel;
};

const row = (panel: MountedPanel, name: string): Element | null =>
  [...panel.document.querySelectorAll('.pane-repo .row')].find(
    (i) => i.querySelector('.fname')?.textContent === name,
  ) ?? null;
const tab = (panel: MountedPanel, label: string) =>
  panel.click(panel.document.querySelector(`button.tab[aria-label="${label}"]`));
const opened = (panel: MountedPanel) => ({
  source: panel.requests('file.open'),
  rendered: panel.requests('file.render'),
});

test('html open: opens the source by default', async () => {
  const panel = await mount();
  await tab(panel, 'Explorer');
  await panel.click(row(panel, 'report.html'));
  assert.deepEqual(opened(panel), { source: [REPORT], rendered: [] });
});

test('html open: offers the other way in the menu', async () => {
  const panel = await mount();
  await tab(panel, 'Explorer');
  await panel.fromMenu(row(panel, 'report.html'), 'Open Rendered');
  assert.deepEqual(opened(panel), { source: [], rendered: [REPORT] });

  const rendering = await mount({ htmlClick: 'render' });
  await tab(rendering, 'Explorer');
  await rendering.fromMenu(row(rendering, 'report.html'), 'Open Source');
  assert.deepEqual(opened(rendering), { source: [REPORT], rendered: [] });
});

test('html open: renders only html files when the setting says so', async () => {
  const panel = await mount({ htmlClick: 'render' });
  await tab(panel, 'Explorer');
  await panel.click(row(panel, 'report.html'));
  await panel.click(row(panel, 'README.md'));
  assert.deepEqual(opened(panel), { source: [PLAIN], rendered: [REPORT] });
});

test('html open: the open button of a changed file follows the setting', async () => {
  const panel = await mount({ htmlClick: 'render' });
  await panel.click(row(panel, 'report.html')?.querySelector('button[aria-label="Open file"]') ?? null);
  assert.deepEqual(opened(panel), { source: [], rendered: [REPORT] });
});

test('html open: search results open the source', async () => {
  const panel = await mount({ htmlClick: 'render' });
  await tab(panel, 'Explorer');
  await panel.click(panel.document.querySelector('button[aria-label="Search the contents of the files"]'));
  const search = panel.document.querySelector('input.search');
  await panel.type(search, 'token');
  search?.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  await panel.click(panel.document.querySelector('.hit'));
  assert.deepEqual(opened(panel), { source: [REPORT], rendered: [] });
});
