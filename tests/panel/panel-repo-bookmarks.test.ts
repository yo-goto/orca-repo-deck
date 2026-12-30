import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test, vi } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';
import { switchView, viewChecked } from './view-menu';

const API = '/Users/dev/work/api';

let panel: MountedPanel;
let tree: string[] = ['README.md', 'docs/auth.md', 'src/auth/session.ts'];
const extra = {
  'repo.tree': () => ({ paths: tree, dirs: [], ignored: [], total: tree.length }),
  'repo.files': ({ path }: { path: string }) => {
    const files = path === API ? [{ path: 'src/auth/session.ts', statusLetter: 'M', changeGroup: 'unstaged' }] : [];
    return { files, total: files.length };
  },
};
const mount = (): Promise<MountedPanel> =>
  mountPanel(Window, 'changes', extra as Record<string, (input: unknown) => unknown>);

beforeAll(async () => {
  panel = await mount();
});
beforeEach(async () => {
  if (hasView() && (await viewChecked(panel, toolsScope(), 'Only with changes'))) await toggleChanged();
  await panel.pick('api');
  await openTab('Explorer');
  if (folderButton()?.getAttribute('aria-pressed') === 'true') await panel.click(folderButton());
  await panel.pick('web');
  await openTab('Explorer');
  if (folderButton()?.getAttribute('aria-pressed') === 'true') await panel.click(folderButton());
  const marked = () => find('.pane-repos button[aria-label="Remove the repo bookmark"]');
  while (marked() !== null) await panel.click(marked());
  await panel.pick('api');
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const find = (selector: string): Element | null => panel.document.querySelector(selector);
const repoRow = (name: string): Element | undefined =>
  [...panel.document.querySelectorAll('.row.repo')].find((r) => r.querySelector('.fname')?.textContent === name);
const repoStar = (name: string): Element | null =>
  repoRow(name)?.querySelector(
    'button[aria-label="Bookmark this repo"], button[aria-label="Remove the repo bookmark"]',
  ) ?? null;
const folderButton = (): Element | null => find('.pane-repo .repo-folder-bm');
/** Picks the repo and turns its folder bookmark on or off, from the Explorer. */
const pressFolderButton = async (name: string): Promise<void> => {
  await panel.pick(name);
  await openTab('Explorer');
  await panel.click(folderButton());
};
const body = (): Element => find('.pane-repo > .pane-body')!;
const allView = (): Element | null => find('.pane-bookmarks > .pane-body');
const toolsScope = (): Element =>
  (find('.pane-bookmarks button[aria-label="View"]') ? find('.pane-bookmarks') : find('.pane-repo'))!;
const hasView = (): boolean => toolsScope().querySelector('button[aria-label="View"]') !== null;
const toggleChanged = (): Promise<void> => switchView(panel, toolsScope(), 'Only with changes');
const openTab = (label: string) => panel.click(find(`button.tab[aria-label="${label}"]`));
const fileNames = (root: Element): string[] =>
  [...root.querySelectorAll('.row .fname')].map((e) => e.textContent ?? '');
const folders = (root: Element): string[] =>
  [...root.querySelectorAll('details.dir > summary .stitle')].map((e) => e.textContent ?? '');

test('panel: the button of the Explorer bookmarks the repo folder and survives a reload', async () => {
  await pressFolderButton('api');
  assert.deepEqual(panel.storage.get('bookmarks'), { [API]: ['/'] });
  // The panel saves the selected repo after a delay: reloading earlier would restore the one selected before.
  await vi.waitFor(() => assert.equal((panel.storage.get('view') as { selected?: string }).selected, API));
  Object.assign(SCENARIOS.changes.storage, Object.fromEntries(panel.storage));
  const first = panel;
  panel = await mount();
  await first.close();
  assert.equal(folderButton()?.getAttribute('aria-pressed'), 'true');
  await panel.click(folderButton());
  assert.deepEqual(panel.storage.get('bookmarks'), {});
});

test('panel: the Explorer repo folder bookmark sits in the search tools row as an icon button', async () => {
  const button = folderButton();
  assert.ok(button);
  assert.equal(button.closest('.list-tools') !== null, true);
  assert.equal(button.getAttribute('aria-label'), 'Bookmark the repo folder');
  assert.equal(button.textContent, '');
  assert.equal(button.getAttribute('aria-pressed'), 'false');

  await panel.click(button);

  const pressed = folderButton();
  assert.equal(pressed?.getAttribute('aria-pressed'), 'true');
  assert.equal(pressed?.classList.contains('primary'), true);
});

test('panel: a repo bookmark adds nothing to the Bookmarks lists', async () => {
  await panel.click(repoStar('api'));
  assert.deepEqual(panel.storage.get('repoBookmarks'), [API]);
  assert.deepEqual(panel.storage.get('bookmarks'), {});
  await openTab('Bookmarks');
  assert.deepEqual(fileNames(body()), []);
  assert.equal(find('.pane-bookmarks > .pane-head .cnt')?.textContent, '0');
});

test('panel: a bookmarked repo folder lists its files without a root folder row', async () => {
  await pressFolderButton('api');
  await openTab('Bookmarks');
  assert.deepEqual(folders(body()), ['docs', 'src']);
  assert.deepEqual(fileNames(body()), ['README.md']);
  assert.deepEqual(folders(find('.pane-bookmarks > .pane-body .tree')!), ['docs', 'src']);
  assert.deepEqual(fileNames(allView()!), ['README.md']);
  assert.equal(find('.pane-bookmarks > .pane-head .cnt')?.textContent, '1');
});

test('panel: a file created after the repo folder was bookmarked is listed', async () => {
  await pressFolderButton('api');
  await openTab('Bookmarks');
  tree = [...tree, 'CHANGELOG.md'];
  await panel.click(find('button[aria-label="Refresh all repos"]'));
  assert.ok(fileNames(body()).includes('CHANGELOG.md'));
});

test('panel: only with changes narrows a bookmarked repo folder to its changes', async () => {
  await pressFolderButton('web');
  await pressFolderButton('api');
  await openTab('Bookmarks');
  await toggleChanged();
  assert.deepEqual(fileNames(body()), ['session.ts']);
  assert.deepEqual(fileNames(allView()!), ['session.ts']);
  const headings = [...allView()!.querySelectorAll(':scope > .list > details > summary .stitle')].map(
    (e) => e.textContent,
  );
  assert.deepEqual(headings, ['api']);
});

test('panel: a content search of a bookmarked repo folder searches the whole repo', async () => {
  await pressFolderButton('api');
  await openTab('Bookmarks');
  await panel.click(find('.pane-repo button[aria-label*="ontents"]'));
  await panel.type(find('#q-bookmarks'), 'token');
  find('#q-bookmarks')!.dispatchEvent(
    new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
  );
  await panel.setShown(true);
  assert.deepEqual(panel.requests('repo.grep'), [{ path: API, query: 'token' }]);
});

test('panel: the Bookmarks tab shows the repo folder bookmark and removes it', async () => {
  await openTab('Bookmarks');
  assert.equal(folderButton() === null, true);
  await pressFolderButton('api');
  await openTab('Bookmarks');
  assert.equal(folderButton()?.getAttribute('aria-pressed'), 'true');
  await panel.click(folderButton());
  assert.deepEqual(panel.storage.get('bookmarks'), {});
  assert.equal(folderButton() === null, true);
  assert.deepEqual(fileNames(body()), []);
});

test('panel: a repo heading of the Bookmarks pane shows the repo folder bookmark and removes it', async () => {
  await pressFolderButton('api');
  await panel.click(find('.pane-bookmarks > .pane-body summary button[aria-label="Remove the bookmark"]'));
  assert.deepEqual(panel.storage.get('bookmarks'), {});
});
