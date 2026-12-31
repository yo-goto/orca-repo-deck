import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { RepoStatus } from '../../src/protocol/protocol';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const ROOT = '/Users/dev/work';
const base = SCENARIOS.changes.handlers['repos.list']!(undefined);
const repos: RepoStatus[] = [
  ...base.repos.map((r) => (r.name === 'packages/ui' && r.error === undefined ? { ...r, unstaged: 1 } : r)),
  { name: 'api/lib', path: `${ROOT}/api/lib`, error: 'e' },
];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': () => ({ ...base, repos }),
    'repo.fetch': () => ({ ok: true }),
  });
});
beforeEach(() => {
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const all = (selector: string, root: ParentNode = panel.document): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(selector),
];
const row = (name: string): HTMLElement | undefined =>
  all('.row.repo').find((r) => r.querySelector('.fname')?.textContent === name);
const desc = (name: string): string[] =>
  [...(row(name)?.querySelector('.desc')?.children ?? [])].map((e) => e.textContent);
const folderPath = (name: string): string | undefined =>
  folderGroup(name).querySelector(':scope > summary .hide-btn')?.getAttribute('title')?.split(' in ')[1];
const folderGroup = (name: string): HTMLDetailsElement =>
  all('.pane-repos details.dir').find(
    (d) => d.querySelector(':scope > summary .stitle')?.textContent === name,
  ) as HTMLDetailsElement;

test('panel: a repo row shows its branch, change counts, upstream state and stash', () => {
  assert.deepEqual(desc('api'), ['feat/auth-refresh', '2 S', '3 M', '1 ?', 'stash 1']);
  assert.equal(row('api')?.querySelector('.arrows')?.textContent, '↑2 ↓0');
  assert.equal(row('web')?.querySelector('.arrows')?.textContent, '↑0 ↓4');
  assert.deepEqual(desc('docs'), ['main']);
  assert.ok(row('docs')?.querySelector('.arrows') === null);
  assert.deepEqual(desc('infra'), ['release/2026-12', '2 !', '1 M']);
  assert.deepEqual(desc('cli'), ['main', 'no upstream']);
  assert.deepEqual(desc('ui'), ['detached HEAD', '1 M']);
  assert.match(row('legacy')?.textContent ?? '', /bad object HEAD/);
});

test('panel: a folder group shows how many of its repos have changes, and collapses', async () => {
  const group = folderGroup('packages');
  assert.equal(group.querySelector(':scope > summary .pill')?.textContent, '1');
  assert.equal(group.open, true);
  group.open = false;
  group.dispatchEvent(new panel.document.defaultView!.Event('toggle'));
  await panel.click(panel.document.querySelector('button[aria-label="Flat list of repos"]'));
  await panel.click(panel.document.querySelector('button[aria-label="Repos grouped by folder (collapsible)"]'));
  assert.equal(folderGroup('packages').open, false);
});

test('panel: one button switches between the list and the tree', async () => {
  const toggles = (): string[] =>
    [...panel.document.querySelectorAll('.pane-repos > .pane-head button[aria-label*="repos" i]')]
      .map((b) => b.getAttribute('aria-label') ?? '')
      .filter((label) => /^(Flat list of repos|Repos grouped by folder)/.test(label));
  assert.deepEqual(toggles(), ['Flat list of repos']);
  await panel.click(panel.document.querySelector('button[aria-label="Flat list of repos"]'));
  assert.deepEqual(toggles(), ['Repos grouped by folder (collapsible)']);
  await panel.click(panel.document.querySelector('button[aria-label="Repos grouped by folder (collapsible)"]'));
  assert.deepEqual(toggles(), ['Flat list of repos']);
});

test('panel: the hide button of a folder heading does not sit between its counts', () => {
  const summary = folderGroup('packages').querySelector(':scope > summary')!;
  const parts = [...summary.children].map((e) => (e.classList.item(0) === 'btn' ? 'hide' : e.classList.item(0)));
  assert.deepEqual(parts, ['stitle', 'hide', 'hide', 'pill', 'cnt']);
});

test('panel: the repo count of a folder heading says what it counts', () => {
  const countTitle = (name: string) => folderGroup(name).querySelector(':scope > summary .cnt')?.getAttribute('title');
  assert.equal(countTitle('packages'), `2 repos in ${folderPath('packages')}`);
});

test('panel: hiding a folder hides its repos, and Fetch leaves hidden repos out', async () => {
  const hideTitle = () => folderGroup('packages').querySelector(':scope > summary .hide-btn')?.getAttribute('title');
  assert.match(hideTitle() ?? '', /^Hide the 2 repos in /);
  await panel.click(folderGroup('packages').querySelector(':scope > summary .hide-btn'));
  assert.deepEqual((panel.storage.get('hidden') as string[]).sort(), [`${ROOT}/packages/cli`, `${ROOT}/packages/ui`]);
  assert.ok(row('ui') === undefined);
  await panel.click(panel.document.querySelector('button[aria-label^="2 hidden"]'));
  assert.match(hideTitle() ?? '', /^Show the 2 repos in .* again$/);
  await panel.click(panel.document.querySelector('button[aria-label^="2 hidden"]'));
  assert.ok(row('ui') === undefined);
  await panel.click(panel.document.querySelector('button[aria-label="Refresh and fetch menu"]'));
  await panel.click(
    [...panel.document.querySelectorAll('.menu [role="menuitem"]')].find((el) => el.textContent.startsWith('Fetch')) ??
      null,
  );
  const fetched = (panel.requests('repo.fetch') as { path: string }[]).map((i) => i.path).sort();
  assert.deepEqual(
    fetched,
    repos
      .filter((r) => !r.name.startsWith('packages/'))
      .map((r) => r.path)
      .sort(),
  );
});

test('panel: nested repo rows are drawn under the parent row and hiding the parent hides only it', async () => {
  const nestedRows = () => row('api')?.nextElementSibling;
  assert.equal(nestedRows()?.classList.contains('tree'), true);
  assert.deepEqual(
    all('.row.repo .fname', nestedRows() as ParentNode).map((e) => e.textContent),
    ['lib'],
  );
  await panel.click(row('api')?.querySelector('.hide-btn') ?? null);
  assert.equal(row('api') === undefined, true);
  assert.equal((panel.storage.get('hidden') as string[]).includes(`${ROOT}/api/lib`), false);
  assert.equal(folderGroup('api').querySelector('.row.repo .fname')?.textContent, 'lib');
  assert.equal(
    folderGroup('api').querySelector(':scope > summary .cnt')?.getAttribute('title'),
    `1 repo in ${folderPath('api')}`,
  );
});

const press = (label: string) => panel.click(panel.document.querySelector(`.pane-repos button[aria-label="${label}"]`));
const starOf = (name: string): Element | null =>
  row(name)?.querySelector('button[aria-label*="repo bookmark"], button[aria-label="Bookmark this repo"]') ?? null;
const names = (): string[] => all('.pane-repos .row.repo .fname').map((e) => e.textContent ?? '');

const openFolderGroups = (): void => {
  for (const d of all('.pane-repos details:not([open])') as HTMLDetailsElement[]) {
    d.open = true;
    d.dispatchEvent(new panel.document.defaultView!.Event('toggle'));
  }
};

/** Every repo listed again, with no star and no filter: earlier tests hide repos and close folders. */
const reset = async (): Promise<void> => {
  const hiddenToggle = () => panel.document.querySelector('.pane-repos button[aria-label*=" hidden"]');
  if (hiddenToggle() !== null) {
    await panel.click(hiddenToggle());
    openFolderGroups();
    while (panel.document.querySelector('.row.repo.hidden') !== null)
      await panel.click(panel.document.querySelector('.row.repo.hidden .hide-btn'));
  }
  openFolderGroups();
  const filter = (label: string) => panel.document.querySelector(`.pane-repos button[aria-label="${label}"]`);
  for (const label of ['Only bookmarked', 'Only with changes'])
    if (filter(label)?.getAttribute('aria-pressed') === 'true') await panel.click(filter(label));
  const marked = () => panel.document.querySelector('.pane-repos button[aria-label="Remove the repo bookmark"]');
  while (marked() !== null) await panel.click(marked());
};

test('panel: only bookmarked lists the bookmarked repos', async () => {
  await reset();
  const before = names();
  await panel.click(starOf('web'));
  await panel.click(starOf('docs'));
  await press('Only bookmarked');
  assert.deepEqual(names().sort(), ['docs', 'web']);
  assert.equal(panel.storage.get('reposBookmarked'), true);
  await press('Only bookmarked');
  assert.deepEqual(names(), before);
});

test('panel: only bookmarked keeps the tree of bookmarked repos', async () => {
  await reset();
  await panel.click(starOf('ui'));
  await press('Only bookmarked');
  assert.deepEqual(names(), ['ui']);
  assert.deepEqual(
    all('.pane-repos details.dir > summary .stitle').map((e) => e.textContent),
    ['packages'],
  );
});

test('panel: only bookmarked explains an empty list', async () => {
  await reset();
  const pane = () => panel.document.querySelector('.pane-repos > .pane-body')?.textContent ?? '';
  await press('Only bookmarked');
  assert.match(pane(), /No bookmarked repos\. Turn off Only bookmarked/);
  await press('Only bookmarked');
  await panel.click(starOf('docs'));
  await press('Only bookmarked');
  await press('Only with changes');
  assert.match(pane(), /No bookmarked repos with changes\./);
});

test('panel: only bookmarked survives a reload', async () => {
  await reset();
  await panel.click(starOf('web'));
  await press('Only bookmarked');
  Object.assign(SCENARIOS.changes.storage, Object.fromEntries(panel.storage));
  const reloaded = await mountPanel(Window, 'changes', { 'repos.list': () => ({ ...base, repos }) });
  const pressed = reloaded.document.querySelector('.pane-repos button[aria-label="Only bookmarked"]');
  assert.equal(pressed?.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(
    [...reloaded.document.querySelectorAll('.pane-repos .row.repo .fname')].map((e) => e.textContent),
    ['web'],
  );
  await reloaded.close();
});
