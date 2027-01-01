import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes');
  await panel.click($('button.tab[aria-label="Graph"]'));
  await panel.click(toggle());
});
afterAll(() => panel.close());

const $ = (selector: string): HTMLElement | null => panel.document.querySelector(selector);
const $$ = (selector: string): HTMLElement[] => [...panel.document.querySelectorAll<HTMLElement>(selector)];
const toggle = (): HTMLElement | null => $('.gtools button[aria-label="Find a commit"]');
const box = (): HTMLInputElement => $('#q-graph') as HTMLInputElement;
const rows = (cls: string): string[] => $$(`.grow.${cls} .gsub`).map((r) => r.textContent);
const press = async (key: string, shiftKey = false): Promise<void> => {
  const event = new panel.document.defaultView!.KeyboardEvent('keydown', { key, shiftKey, bubbles: true });
  box().dispatchEvent(event);
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

test('panel: searching the graph marks the matching commits and keeps every row', async () => {
  const total = $$('.grow:not(.unc)').length;
  await panel.type(box(), 'FIX');
  const found = ["Merge branch 'fix/login-redirect'", 'fix: keep the redirect after login'];
  assert.deepEqual(rows('ghit'), found);
  assert.deepEqual(rows('gfocus'), [found[0]]);
  assert.equal($$('.grow:not(.unc)').length, total);
  assert.equal($$('.grow.gmiss').length, total - found.length);
  assert.match($('.gcount')!.textContent, /1 \/ 2/);
  // One band across both columns for each match, and the current one is marked apart.
  assert.equal($$('.gstripe').length, found.length);
  assert.equal($$('.gstripe.gfocus').length, 1);
});

test('panel: Enter and Shift+Enter move the current match and wrap around', async () => {
  await panel.type(box(), 'feat');
  const hits = rows('ghit');
  assert.ok(hits.length >= 3);
  assert.equal(rows('gfocus')[0], hits[0]);
  await press('Enter');
  assert.equal(rows('gfocus')[0], hits[1]);
  await press('Enter', true);
  await press('Enter', true);
  assert.equal(rows('gfocus')[0], hits[hits.length - 1]);
});

test('panel: the match is searched in the hash too', async () => {
  await panel.type(box(), 'c6');
  assert.deepEqual(rows('gfocus'), ['docs: describe the session lifetime']);
});

test('panel: a query without a match says so and marks no commit', async () => {
  await panel.type(box(), 'zzzz');
  assert.deepEqual(rows('ghit'), []);
  assert.equal($$('.gstripe').length, 0);
  assert.match($('.gcount')!.textContent, /No match/);
});

test('panel: Escape clears the search and every row is plain again', async () => {
  await panel.type(box(), 'fix');
  await press('Escape');
  assert.equal(box().value, '');
  assert.equal($$('.grow.gmiss, .grow.ghit').length, 0);
  assert.ok($('.gcount') === null);
});

test('panel: the arrow buttons step to the next and the previous match, and are off without a match', async () => {
  await panel.type(box(), 'feat');
  const hits = rows('ghit');
  const button = (label: string): HTMLElement => $(`.search-box button[aria-label="${label}"]`)!;
  await panel.click(button('Next match (Enter)'));
  assert.equal(rows('gfocus')[0], hits[1]);
  await panel.click(button('Previous match (Shift+Enter)'));
  assert.equal(rows('gfocus')[0], hits[0]);
  await panel.type(box(), 'zzzz');
  assert.ok(button('Next match (Enter)').hasAttribute('disabled'));
  assert.ok(button('Previous match (Shift+Enter)').hasAttribute('disabled'));
});

test('panel: a new query starts from its first match, not from where the last one stood', async () => {
  await panel.type(box(), 'feat');
  const hits = rows('ghit');
  await press('Enter');
  assert.equal(rows('gfocus')[0], hits[1]);
  await panel.type(box(), 'fea');
  assert.equal(rows('gfocus')[0], hits[0]);
  assert.match($('.gcount')!.textContent, new RegExp(`^1 / ${hits.length}$`));
});

test('panel: a blank query shows no count and no band', async () => {
  await panel.type(box(), '   ');
  assert.ok($('.gcount') === null);
  assert.equal($$('.gstripe').length, 0);
  assert.equal($$('.grow.gmiss').length, 0);
});

test('graph toolbar: Escape in an empty box hides the search row, and the toggle opens it again', async () => {
  await panel.type(box(), '');
  await press('Escape');
  assert.ok($('#q-graph') === null);
  assert.equal(toggle()!.getAttribute('aria-pressed'), 'false');
  await panel.click(toggle());
  assert.ok($('#q-graph') !== null);
  assert.equal(toggle()!.getAttribute('aria-pressed'), 'true');
  assert.equal(panel.document.activeElement?.id, 'q-graph');
});

test('graph toolbar: closing the search with the toggle also clears the text, so no commit stays marked', async () => {
  await panel.type(box(), 'feat');
  assert.ok($$('.grow.ghit').length > 0);
  await panel.click(toggle());
  assert.ok($('#q-graph') === null);
  assert.equal($$('.grow.ghit, .grow.gmiss').length, 0);
  await panel.click(toggle());
  assert.equal(box().value, '');
});

test('graph toolbar: the search row stays while the box holds text', async () => {
  await panel.type(box(), 'feat');
  await panel.click($('button.tab[aria-label="Changes"]'));
  await panel.click($('button.tab[aria-label="Graph"]'));
  assert.equal(box().value, 'feat');
});
