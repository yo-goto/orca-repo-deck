import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';
import { switchView, viewChecked } from './view-menu';

let panel: MountedPanel;
let fetchGate: Promise<void> = Promise.resolve();
const scan = SCENARIOS.conflict.handlers['repos.list']!(undefined);
let repos = scan.repos;
let source = 'workspace:work';
beforeAll(async () => {
  panel = await mountPanel(Window, 'conflict', {
    'repos.list': () => ({ ...scan, repos, source }),
    'repo.fetch': async () => {
      await fetchGate;
      return { ok: true };
    },
  });
});
afterAll(() => panel.close());

const $ = (selector: string) => panel.document.querySelector(selector);
const refresh = () => panel.click($('button[aria-label="Refresh all repos"]'));
const paneHead = () => $('.pane-repos .pane-head')!;
const refreshButton = () => paneHead().querySelector('button[aria-label="Refresh all repos"]');
const menuButton = () => paneHead().querySelector('button[aria-label="Refresh and fetch menu"]');
const menuItems = () => [...panel.document.querySelectorAll('.menu [role="menuitem"]')];
const later = (ms: number) => new Promise((r) => setTimeout(r, ms));
const attention = () => $('.pane-repos .pane-head .attn-btn');
const listed = () => [...panel.document.querySelectorAll('.pane-repos .row.repo .fname')].map((el) => el.textContent);
const paneCount = () => $('.pane-repos .pane-head .cnt')?.textContent;
const hide = (name: string) =>
  panel.click(
    [...panel.document.querySelectorAll('.row.repo')]
      .find((el) => el.querySelector('.fname')?.textContent === name)!
      .querySelector('.hide-btn'),
  );

test('header: the first row holds the root name alone, the second the source', () => {
  const head = $('.header .root-head')!;
  assert.equal(head.querySelector('.root-name')?.textContent, 'work');
  assert.ok(head.querySelector('button[aria-label="Refresh all repos"]') === null);
  assert.ok(head.querySelector('.attn-btn') === null);
  assert.ok(head.querySelector('button[aria-label^="Fetch every repo"]') === null);
  assert.equal($('.header .root-source')?.textContent, 'work');
  assert.ok(head.nextElementSibling?.classList.contains('root-source') === true);
  assert.ok($('.header .summary') === null);
  assert.ok($('.header .chip') === null);
});

test('header: the refresh button and its menu arrow sit at the end of the Repositories pane header', () => {
  const buttons = [...paneHead().querySelectorAll('button.btn')];
  assert.ok(refreshButton());
  assert.ok(menuButton());
  assert.ok(buttons.at(-2) === refreshButton() && buttons.at(-1) === menuButton());
  assert.equal(menuButton()?.getAttribute('aria-haspopup'), 'menu');
  // Tab follows the document order, so the two parts are reached one after the other
  for (const part of [refreshButton(), menuButton()]) assert.ok(part?.getAttribute('tabindex') === null);
  assert.ok($('.pane-repos button[aria-label^="Fetch every repo"]') === null);
});

test('header: the attention button sits in the Repositories pane header, before the list buttons', () => {
  const buttons = [...paneHead().querySelectorAll('button.btn')].filter((el) => !el.classList.contains('pane-toggle'));
  assert.ok(attention());
  assert.ok(buttons.find((el) => !el.classList.contains('pane-grip')) === attention());
});

test('header: the View menu of the pane holds the list switches, and its button has a dot only while one differs', async () => {
  const head = paneHead();
  const view = () => paneHead().querySelector('button[aria-label="View"]');
  // this scenario lists the repos flat, which is not what a panel never touched shows
  assert.equal(await viewChecked(panel, head, 'Tree by folder'), false);
  assert.equal(await viewChecked(panel, head, 'Only with changes'), false);
  assert.equal(await viewChecked(panel, head, 'Only bookmarked'), false);
  assert.equal(view()?.classList.contains('has-dot'), true);
  await switchView(panel, head, 'Tree by folder');
  assert.equal(view()?.classList.contains('has-dot'), false);
  await switchView(panel, head, 'Tree by folder');
  assert.equal(view()?.classList.contains('has-dot'), true);
});

test('header: the refresh button runs refresh only, and the arrow opens the menu', async () => {
  const scans = panel.requests('repos.list').length;
  await panel.click(refreshButton());
  assert.equal(panel.requests('repos.list').length, scans + 1);
  assert.equal(panel.requests('repo.fetch').length, 0);
  assert.equal(menuItems().length, 0);
  await panel.click(menuButton());
  assert.deepEqual(
    menuItems().map((el) => el.textContent),
    ['Refresh all 7 repos', 'Fetch all 7 repos (git fetch)'],
  );
  await panel.click(menuItems()[0]!);
  assert.equal(menuItems().length, 0);
  assert.equal(panel.requests('repos.list').length, scans + 2);
});

test('header: the refresh menu is a menu of two items; the first has the focus, and Escape closes it back onto the arrow', async () => {
  await panel.click(menuButton());
  const menu = panel.document.querySelector('.menu');
  assert.equal(menu?.getAttribute('role'), 'menu');
  assert.equal(menuItems().length, 2);
  assert.ok(panel.document.activeElement === menuItems()[0]);
  panel.document.dispatchEvent(new panel.document.defaultView!.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(menuItems().length, 0);
  assert.ok(panel.document.activeElement === menuButton());
});

test('header: the menu fetches every active repo once, then rescans', async () => {
  const scans = panel.requests('repos.list').length;
  await panel.click(menuButton());
  await panel.click(menuItems()[1]!);
  const paths = (panel.requests('repo.fetch') as { path: string }[]).map((i) => i.path);
  assert.deepEqual(paths.sort(), scan.repos.map((r) => r.path).sort());
  assert.equal(menuItems().length, 0);
  assert.equal(panel.requests('repos.list').length, scans + 1);
});

test('header: refresh and fetch cover every active repo while the attention filter narrows the list', async () => {
  await panel.click(attention());
  assert.equal(listed().length, 2);
  const scans = panel.requests('repos.list').length;
  const fetched = panel.requests('repo.fetch').length;
  await panel.click(menuButton());
  assert.equal(menuItems()[0]?.textContent, 'Refresh all 7 repos');
  await panel.click(menuItems()[1]!);
  assert.equal(panel.requests('repo.fetch').length - fetched, 7);
  assert.equal(panel.requests('repos.list').length, scans + 1);
  await panel.click(attention());
});

test('header: the refresh button shows progress while a fetch runs', async () => {
  let open = (): void => undefined;
  fetchGate = new Promise((resolve) => {
    open = resolve;
  });
  await panel.click(menuButton());
  const pressed = panel.click(menuItems()[1]!);
  await later(30);
  assert.equal(refreshButton()?.getAttribute('aria-busy'), 'true');
  open();
  await pressed;
  await later(30);
  assert.equal(refreshButton()?.getAttribute('aria-busy'), null);
  fetchGate = Promise.resolve();
});

test('header: the buttons a collapsed Repositories pane keeps still work', async () => {
  const toggle = () => $('.pane-repos .pane-toggle');
  await panel.click(toggle());
  const scans = panel.requests('repos.list').length;
  await panel.click(refreshButton());
  assert.equal(panel.requests('repos.list').length, scans + 1);
  await panel.click(menuButton());
  assert.equal(menuItems().length, 2);
  await panel.click(menuItems()[0]!);
  await panel.click(attention());
  assert.equal(attention()?.getAttribute('aria-pressed'), 'true');
  await panel.click(attention());
  assert.equal(attention()?.getAttribute('aria-pressed'), 'false');
  await panel.click(toggle());
});

test('header: a collapsed Repositories pane keeps its refresh menu and attention button', async () => {
  const toggle = () => $('.pane-repos .pane-toggle');
  await panel.click(toggle());
  assert.ok($('.pane-repos.collapsed'));
  assert.ok(refreshButton());
  assert.ok(menuButton());
  assert.equal(attention()?.textContent, '!2');
  assert.ok(paneHead().querySelector('button[aria-label="Filter by path or branch"]') === null);
  await panel.click(toggle());
  assert.ok($('.pane-repos.collapsed') === null);
});

test('header: the source of a workspace is its name alone, any other source is a warning', async () => {
  const line = () => $('.header .root-source')!;
  assert.equal(line().classList.contains('warn'), false);
  assert.ok(line().querySelector('svg') === null);
  source = 'setting';
  await refresh();
  assert.equal(line().textContent, 'rootDir setting');
  assert.equal(line().classList.contains('warn'), true);
  assert.ok(line().querySelector('svg'));
  source = 'ambiguous';
  await refresh();
  assert.match(line().textContent ?? '', /^several workspaces share this name and branch/);
  assert.equal(line().classList.contains('warn'), true);
  source = 'workspace:work';
  await refresh();
  assert.equal(line().classList.contains('warn'), false);
});

test('header: the attention button counts unreadable and conflicted repos, with the two counts in its tooltip', () => {
  assert.equal(attention()?.textContent, '!2');
  assert.match(attention()?.getAttribute('title') ?? '', /1 unreadable, 1 in conflict/);
  assert.equal(attention()?.getAttribute('aria-pressed'), 'false');
});

test('header: the attention button narrows the repo list and a second press restores it', async () => {
  const all = listed();
  assert.equal(all.length, 7);
  assert.equal(paneCount(), '7');
  await panel.click(attention());
  assert.deepEqual([...listed()].sort(), ['infra', 'legacy']);
  assert.equal(paneCount(), '2 / 7');
  assert.equal(attention()?.getAttribute('aria-pressed'), 'true');
  await panel.click(attention());
  assert.deepEqual(listed(), all);
  assert.equal(paneCount(), '7');
  assert.equal(attention()?.getAttribute('aria-pressed'), 'false');
});

test('header: with the filter on, the list returns to everything once no repo needs attention', async () => {
  await panel.click(attention());
  assert.equal(listed().length, 2);
  repos = scan.repos.filter((r) => r.name === 'docs');
  await refresh();
  assert.ok(attention() === null);
  assert.deepEqual(listed(), ['docs']);
  repos = scan.repos;
  await refresh();
  assert.equal(attention()?.getAttribute('aria-pressed'), 'true');
  await panel.click(attention());
});

test('header: hiding exception repos removes them from the attention count, and the button goes with the last one', async () => {
  await hide('infra');
  assert.equal(attention()?.textContent, '!1');
  assert.match(attention()?.getAttribute('title') ?? '', /1 unreadable/);
  await hide('legacy');
  assert.ok(attention() === null);
});

test('panel: the Repositories pane has no row above the list, and no counter at zero', async () => {
  repos = [];
  await refresh();
  assert.ok(!panel.document.querySelector('.pane-repos .pane-lead'));
  assert.ok(!panel.document.querySelector('.pane-repos .count-btn'));
});
