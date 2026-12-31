import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
const scan = SCENARIOS.conflict.handlers['repos.list']!(undefined);
let repos = scan.repos;
let source = 'workspace:work';
beforeAll(async () => {
  panel = await mountPanel(Window, 'conflict', { 'repos.list': () => ({ ...scan, repos, source }) });
});
afterAll(() => panel.close());

const $ = (selector: string) => panel.document.querySelector(selector);
const refresh = () => panel.click($('button[aria-label="Refresh all repos"]'));
const attention = () => $('.header .attn-btn');
const listed = () => [...panel.document.querySelectorAll('.pane-repos .row.repo .fname')].map((el) => el.textContent);
const paneCount = () => $('.pane-repos .pane-head .cnt')?.textContent;
const hide = (name: string) =>
  panel.click(
    [...panel.document.querySelectorAll('.row.repo')]
      .find((el) => el.querySelector('.fname')?.textContent === name)!
      .querySelector('.hide-btn'),
  );

test('header: the first row holds the root name and the actions, the second the source', () => {
  const head = $('.header .root-head')!;
  assert.equal(head.querySelector('.root-name')?.textContent, 'work');
  assert.ok(head.querySelector('button[aria-label="Refresh all repos"]'));
  assert.ok(head.querySelector('button[aria-label^="Fetch every repo"]'));
  assert.equal($('.header .root-source')?.textContent, 'work');
  assert.ok(head.nextElementSibling?.classList.contains('root-source') === true);
  assert.ok($('.header .summary') === null);
  assert.ok($('.header .chip') === null);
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
