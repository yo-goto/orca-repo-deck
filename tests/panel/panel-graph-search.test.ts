import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { paletteFor } from '../../src/core/graph/palette';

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
const press = async (key: string, shiftKey = false, metaKey = false): Promise<void> => {
  const event = new panel.document.defaultView!.KeyboardEvent('keydown', { key, shiftKey, metaKey, bubbles: true });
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

const shown = (): string[] => $$('.grow:not(.unc) .gsub').map((r) => r.textContent);
const haloPaths = (): number =>
  $$('.gsvg path').filter((p) => p.getAttribute('stroke') === 'var(--orca-background)').length;
const filterButton = (): HTMLElement => $('.gfilter')!;

test('panel: the filter button and Cmd+Enter toggle the filter', async () => {
  await panel.type(box(), 'fix');
  const total = $$('.grow:not(.unc)').length;
  assert.ok(total > 2);
  await panel.click(filterButton());
  assert.deepEqual(shown(), ["Merge branch 'fix/login-redirect'", 'fix: keep the redirect after login']);
  assert.equal(filterButton().getAttribute('aria-pressed'), 'true');
  await press('Enter', false, true);
  assert.equal($$('.grow:not(.unc)').length, total);
  assert.equal(filterButton().getAttribute('aria-pressed'), 'false');
  await press('Enter', false, true);
  assert.equal(shown().length, 2);
  await press('Escape');
  assert.equal($$('.grow:not(.unc)').length, total);
  assert.ok(filterButton().hasAttribute('disabled'));
});

test('panel: Cmd+Enter inside a Japanese conversion does not switch the filter', async () => {
  await panel.type(box(), 'fix');
  const event = new panel.document.defaultView!.KeyboardEvent('keydown', {
    key: 'Enter',
    metaKey: true,
    bubbles: true,
  });
  Object.defineProperty(event, 'isComposing', { value: true });
  box().dispatchEvent(event);
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  assert.equal(filterButton().getAttribute('aria-pressed'), 'false');
  await press('Escape');
});

test('panel: without a query the filter button is off and Cmd+Enter does nothing', async () => {
  await panel.type(box(), '');
  const total = $$('.grow').length;
  assert.ok(filterButton().hasAttribute('disabled'));
  await press('Enter', false, true);
  assert.equal($$('.grow').length, total);
  assert.equal(filterButton().getAttribute('aria-pressed'), 'false');
});

test('panel: the match can be stepped while the filter is on', async () => {
  await panel.type(box(), 'fix');
  await press('Enter', false, true);
  assert.equal(rows('gfocus')[0], "Merge branch 'fix/login-redirect'");
  await press('Enter');
  assert.equal(rows('gfocus')[0], 'fix: keep the redirect after login');
  await press('Enter');
  assert.equal(rows('gfocus')[0], "Merge branch 'fix/login-redirect'");
  assert.match($('.gcount')!.textContent, /1 \/ 2/);
  await press('Escape');
});

test('panel: the filtered graph draws a dashed link, and the row says how many commits are not shown below it', async () => {
  await panel.type(box(), 'feat');
  await press('Enter', false, true);
  try {
    assert.deepEqual(
      shown().map((t) => t.split(':')[0]),
      ['feat', 'feat', 'feat'],
    );
    const gapLinks = $$('.gsvg path.gaplink');
    assert.ok(gapLinks.length > 0);
    // Long dashes; the filtered graph draws no halo under any line.
    assert.ok(gapLinks.every((l) => l.getAttribute('stroke-dasharray') === '7px 3px'));
    assert.equal(haloPaths(), 0);
    assert.equal($$('.gsvg circle.node').length, $$('.grow').length);
    // c9 reaches c5 past c8, and c5 reaches c1 past c3 and c2.
    const titles = $$('.grow:not(.unc)').map((r) => r.getAttribute('title') ?? '');
    assert.match(titles[0]!, /Commits not shown below: 1$/);
    assert.match(titles[1]!, /Commits not shown below: 2$/);
    assert.doesNotMatch(titles[2]!, /not shown/);
  } finally {
    await press('Escape');
  }
  assert.ok($$('.grow:not(.unc)').every((r) => !(r.getAttribute('title') ?? '').includes('not shown')));
  // The whole graph keeps its halos, and the one under the dashed uncommitted line is dashed too, so its gaps show no band.
  assert.ok(haloPaths() > 0);
  const dashed = $$('.gsvg path[stroke-dasharray]').filter(
    (l) => l.getAttribute('stroke') !== 'var(--orca-background)',
  );
  assert.ok(dashed.length > 0);
  assert.ok(
    dashed.every(
      (l) => l.previousElementSibling?.getAttribute('stroke-dasharray') === l.getAttribute('stroke-dasharray'),
    ),
  );
});

test('panel: the filter stays on and says no match when nothing matches', async () => {
  await panel.type(box(), 'fix');
  await press('Enter', false, true);
  await panel.type(box(), 'zzzz');
  assert.deepEqual(shown(), []);
  assert.match($('.gcount')!.textContent, /No match/);
  assert.equal(filterButton().getAttribute('aria-pressed'), 'true');
  await press('Escape');
});

test('panel: closing the search row after a filter keeps the opened commit where it stood in the view', async () => {
  await panel.type(box(), 'feat');
  await press('Enter', false, true);
  await openRow('initial commit');
  scroller().scrollTop = 10;
  const before = openIndex();
  await panel.click(toggle());
  const after = openIndex();
  assert.ok(after > before);
  assert.equal(scroller().scrollTop, after * 24 - (before * 24 - 10));
  await panel.click(toggle());
});

const inScheme = (scheme: 'default' | 'muted', colour: string): boolean => {
  const palette = paletteFor(scheme, 'dark');
  return colour === palette.uncommitted || palette.lanes.includes(colour);
};

const nodeColours = (): string[] =>
  $$('.glanes circle.node').map((n) => {
    const fill = n.getAttribute('fill') ?? '';
    return fill.startsWith('var(') ? (n.getAttribute('stroke') ?? '') : fill;
  });

test('panel: a filtered graph is drawn in the colours of the graph scheme, and follows a change of it', async () => {
  panel.document.documentElement.dataset.theme = 'dark';
  await panel.type(box(), 'feat');
  await press('Enter', false, true);
  try {
    assert.ok(nodeColours().every((c) => inScheme('default', c)));
    panel.settings.graphScheme = 'muted';
    panel.changeSetting('graphScheme');
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
    assert.ok(nodeColours().every((c) => inScheme('muted', c)));
    assert.equal(shown().length, 3);
  } finally {
    panel.settings.graphScheme = 'default';
    panel.changeSetting('graphScheme');
    await press('Escape');
  }
});

const openRow = async (text: string): Promise<void> => {
  await panel.click($$('.grow:not(.unc)').find((r) => r.textContent.includes(text)) ?? null);
};
const openIndex = (): number => $$('.glane').findIndex((el) => el.classList.contains('cur'));
const scroller = (): HTMLElement => $('.gscroll')!;

test('panel: clearing the search after a filter keeps the opened commit where it stood in the view', async () => {
  await panel.type(box(), 'feat');
  await press('Enter', false, true);
  await openRow('initial commit');
  scroller().scrollTop = 10;
  const before = openIndex();
  await press('Escape');
  const after = openIndex();
  assert.ok(after > before);
  assert.equal(scroller().scrollTop, after * 24 - (before * 24 - 10));
});

test('panel: turning the filter off keeps the opened commit where it stood in the view', async () => {
  await panel.type(box(), 'feat');
  await press('Enter', false, true);
  await openRow('initial commit');
  scroller().scrollTop = 10;
  const before = openIndex();
  await press('Enter', false, true);
  const after = openIndex();
  assert.ok(after > before);
  assert.equal(scroller().scrollTop, after * 24 - (before * 24 - 10));
  await press('Escape');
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
