import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { ChangedFile } from '../../src/protocol/protocol';

import { mountPanel, type MountedPanel } from './panel-harness';
import { switchView } from './view-menu';

const ROOT = '/Users/dev/work';
const DOCS = `${ROOT}/docs`;

const INFRA_FILES: readonly ChangedFile[] = [{ path: 'README.md', statusLetter: 'M', changeGroup: 'unstaged' }];
let infraFails = false;

type Input = { readonly path: string };

const filesOf = (input: unknown): readonly ChangedFile[] => {
  const { path } = input as Input;
  return path === `${ROOT}/infra` ? INFRA_FILES : [];
};

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks-pane', {
    'repo.files': (input) => ({ files: filesOf(input), total: filesOf(input).length }),
    'repo.tree': (input) => {
      if (infraFails && (input as Input).path === `${ROOT}/infra`) throw new Error('boom');
      const paths = ['package.json', 'README.md', 'docs/auth.md', 'src/auth/session.ts'];
      return { paths, dirs: [], ignored: [], total: paths.length };
    },
    'file.open': () => ({ opened: true }),
    'file.stage': () => ({ ok: true }),
    'repo.grep': (input) => {
      const { path } = input as Input;
      if (path === `${ROOT}/docs`) throw new Error('grep broke');
      const hit = { line: 3, text: 'a token here', cutStart: false, cutEnd: false };
      const found = path === `${ROOT}/api` ? [{ path: 'src/auth/session.ts', hits: [hit] }] : [];
      return { files: found, truncated: false };
    },
  });
});
beforeEach(async () => {
  infraFails = false;
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  if (!open()) await toggle();
  await panel.pick('api');
  await filter('');
  if (contentsOn()) await contentsToggle();
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const view = (): Element => panel.document.querySelector('.pane-bookmarks')!;
const toggle = () => panel.click(view().querySelector('.pane-toggle'));
const open = (): boolean => view().querySelector('.pane-toggle')?.getAttribute('aria-expanded') === 'true';
const title = (d: Element): string => d.querySelector(':scope > summary .stitle')?.textContent ?? '';
const headings = (): Element[] => [
  ...panel.document.querySelectorAll('.pane-bookmarks > .pane-body > .list > details'),
];
const heading = (name: string): Element => headings().find((d) => title(d) === name)!;
const row = (repo: string, name: string): Element =>
  [...heading(repo).querySelectorAll('.row')].find((r) => r.querySelector('.fname')?.textContent === name)!;
const button = (el: Element, label: string): Element | null => el.querySelector(`button[aria-label="${label}"]`);
const tabOn = (): string | null | undefined =>
  panel.document.querySelector('.pane-repo .tab.on')?.getAttribute('aria-label');
const selected = (): string | null | undefined => panel.document.querySelector('.row.repo.cur .fname')?.textContent;
const rightClick = async (el: Element): Promise<void> => {
  const MouseEvent = panel.document.defaultView!.MouseEvent;
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 30 }));
  await settle();
};
const filter = (text: string) => panel.type(panel.document.querySelector('#q-bookmarks-pane'), text);

test('bookmarks pane: one heading for each repo with a bookmark, in the order of the repo list', () => {
  assert.deepEqual(headings().map(title), ['api', 'web', 'docs', 'infra']);
});

test('bookmarks pane: sits between the repositories and the details', () => {
  const panes = [...panel.document.querySelectorAll<HTMLElement>('.pane')].map((p) => p.dataset.pane);
  assert.deepEqual(panes, ['repos', 'bookmarks', 'repo']);
  assert.ok(panel.document.querySelector('.header button[aria-label="Bookmarks of all repos"]') === null);
});

test('bookmarks pane: the header counts the bookmarks and their changes, also while collapsed', async () => {
  const head = () => view().querySelector('.pane-head')!;
  const counts = () => [head().querySelector('.cnt')?.textContent, head().querySelector('.pane-changed')?.textContent];
  assert.deepEqual(counts(), ['6', '1 changed']);
  await toggle();
  assert.equal(view().querySelector('.pane-body') === null, true);
  assert.deepEqual(counts(), ['6', '1 changed']);
});

test('bookmarks pane: collapsing it is saved', async () => {
  await toggle();
  await new Promise((r) => setTimeout(r, 300));
  const { closed } = panel.storage.get('view') as { closed: string[] };
  assert.ok(closed.includes('pane:bookmarks'));
});

test('bookmarks pane: a repo bookmarked for the first time is read and listed', async () => {
  await panel.pick('ui');
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Explorer"]'));
  panel.calls.length = 0;
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Bookmark the repo folder');
  assert.ok(headings().map(title).includes('packages/ui'));
  assert.ok(panel.requests('repo.tree').some((r) => (r as Input).path.endsWith('/packages/ui')));
  assert.equal(heading('packages/ui').querySelector('.row .fname') === null, false);
  await switchView(panel, panel.document.querySelector('.pane-repo')!, 'Bookmark the repo folder');
});

test('bookmarks pane: focus stays on the row of the pane it was on', async () => {
  const focused = (): string | undefined =>
    (panel.document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.pane')?.dataset.pane;
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Bookmarks"]'));
  // The pane comes first in the document: a lookup by key alone would move the focus up to it.
  const own = [...panel.document.querySelectorAll<HTMLElement>('.pane-repo .row')].find(
    (r) => r.querySelector('.fname')?.textContent === 'README.md',
  )!;
  own.focus();
  await panel.click(panel.document.querySelector('.pane-repos button[aria-label="Refresh all repos"]'));
  assert.equal(focused(), 'repo');
});

test('bookmarks pane: a row opens the file of its own repo, not of the selected one', async () => {
  await panel.click(row('web', 'package.json'));
  assert.deepEqual(panel.requests('file.open'), [{ repoPath: `${ROOT}/web`, file: 'package.json' }]);
});

test('bookmarks pane: stage takes the changes of the repo of the row and reads that repo again', async () => {
  await panel.click(button(row('infra', 'README.md'), 'Stage (git add)'));
  assert.deepEqual(panel.requests('file.stage'), [{ path: `${ROOT}/infra`, files: ['README.md'], op: 'stage' }]);
  assert.deepEqual(panel.requests('repo.tree'), [{ path: `${ROOT}/infra`, showIgnored: false }]);
});

test('bookmarks pane: a repo that cannot be read says so under its heading, the others stay', async () => {
  infraFails = true;
  await panel.click(panel.document.querySelector('.pane-repos button[aria-label="Refresh all repos"]'));
  assert.ok(row('web', 'package.json') !== undefined);
  assert.equal(panel.document.querySelector('.header .notice.err')?.textContent, 'boom');
  assert.ok(row('infra', 'README.md') !== undefined, 'a failed reload keeps the rows');
});

test('bookmarks pane: the path filter leaves only the repos with a match', async () => {
  await filter('package');
  assert.deepEqual(headings().map(title), ['web']);
  await filter('nothing-like-this');
  assert.equal(headings().length, 0);
  assert.equal(
    panel.document.querySelector('.pane-bookmarks > .pane-body')?.textContent,
    'No files match "nothing-like-this"',
  );
  await filter('');
});

test('bookmarks pane: Only with changes drops the clean bookmarks', async () => {
  const onlyChanged = () => switchView(panel, view(), 'Only with changes');
  await onlyChanged();
  // web's file is clean and goes; a clean folder bookmark stays, as in the tab
  assert.deepEqual(headings().map(title), ['api', 'docs', 'infra']);
  await onlyChanged();
});

test('bookmarks pane: the button of a heading opens the whole Changes tab of that repo', async () => {
  // A query left in the Changes tab would hide part of the repo
  await panel.pick('infra'); // the one repo with changes, so it has a search box
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Changes"]'));
  await panel.type(panel.document.querySelector('#q-changes'), 'leftover');
  await panel.pick('api');
  await panel.click(button(heading('infra'), 'Show the changes of this repo'));
  assert.equal(open(), true);
  assert.equal(selected(), 'infra');
  assert.equal(tabOn(), 'Changes');
  assert.equal(panel.document.querySelector<HTMLInputElement>('#q-changes')?.value, '');
});

test('bookmarks pane: Show in Changes selects the repo of the row and filters to its path', async () => {
  await rightClick(row('infra', 'README.md'));
  const item = [...panel.document.querySelectorAll('.menu-item')].find((b) => b.textContent === 'Show in Changes');
  await panel.click(item ?? null);
  assert.equal(selected(), 'infra');
  assert.equal(tabOn(), 'Changes');
  assert.equal(panel.document.querySelector<HTMLInputElement>('#q-changes')?.value, 'README.md');
});

const contentsButton = (): Element | null => button(view(), 'Search the contents of the files');
const contentsOn = (): boolean => contentsButton()?.getAttribute('aria-pressed') === 'true';
const contentsToggle = () => panel.click(contentsButton());
const enter = async (): Promise<void> => {
  const KeyboardEvent = panel.document.defaultView!.KeyboardEvent;
  panel.document
    .querySelector('#q-bookmarks-pane')!
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await settle();
};
const fileNames = (repo: string): string[] =>
  [...heading(repo).querySelectorAll('.row .fname')].map((e) => e.textContent ?? '');

test('bookmarks pane: the sort order reorders the rows of each repo and is the one of the tab', async () => {
  const sort = () => view().querySelector('select[aria-label="Sort by"]');
  const bookmarks = (): string[] =>
    [...heading('api').querySelectorAll(':scope .list > *')].map((e) =>
      e.matches('details') ? title(e) : (e.querySelector('.fname')?.textContent ?? ''),
    );
  assert.deepEqual(bookmarks(), ['README.md', 'src/auth']);
  await panel.choose(sort(), 'name');
  assert.deepEqual(bookmarks(), ['src/auth', 'README.md']);
  assert.deepEqual(headings().map(title), ['api', 'web', 'docs', 'infra']);
  assert.equal((panel.storage.get('sort') as { bookmarks: string }).bookmarks, 'name');
  await panel.choose(sort(), 'path');
});

test('bookmarks pane: Enter searches the contents under the bookmarks of every repo', async () => {
  await contentsToggle();
  await filter('token');
  assert.deepEqual(panel.requests('repo.grep'), [], 'typing alone does not search');
  await enter();
  assert.deepEqual(
    (panel.requests('repo.grep') as { path: string; paths: string[] }[]).map((r) => [r.path, r.paths]),
    [
      [`${ROOT}/api`, ['src/auth/', 'README.md']],
      [`${ROOT}/web`, ['package.json']],
      [`${ROOT}/docs`, ['docs/']],
      [`${ROOT}/infra`, ['README.md', 'src/gone.ts']],
    ],
  );
  // Repos without a hit go; the one whose search failed says why
  assert.deepEqual(headings().map(title), ['api', 'docs']);
  assert.deepEqual(fileNames('api'), ['session.ts']);
  assert.equal(heading('api').querySelector('.hit-text')?.textContent, 'a token here');
  assert.equal(heading('docs').querySelector('.notice.err')?.textContent, 'Content search failed: grep broke');
});

test('bookmarks pane: the search of the view leaves the Bookmarks tab alone', async () => {
  await contentsToggle();
  await filter('token');
  await enter();
  await panel.click(panel.document.querySelector('.pane-repo button.tab[aria-label="Bookmarks"]'));
  assert.equal(panel.document.querySelector<HTMLInputElement>('#q-bookmarks')?.value, '');
});

// Last: it changes the stored bookmarks
test('bookmarks pane: removing the last bookmark of a repo drops its heading', async () => {
  await panel.click(button(heading('docs').querySelector('.tree details.dir > summary')!, 'Remove the bookmark'));
  assert.deepEqual(headings().map(title), ['api', 'web', 'infra']);
  assert.equal((panel.storage.get('bookmarks') as Record<string, unknown>)[DOCS], undefined);
});
