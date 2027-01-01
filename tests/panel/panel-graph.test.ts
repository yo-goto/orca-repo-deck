import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { GRAPH } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

const API = '/Users/dev/work/api';

let refuse = false;
let copyFails = false;
let more = false;
let commits = GRAPH;
let hold: Promise<void> | undefined;
let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'graph', {
    'repo.graph': async () => {
      await hold;
      return { commits, head: 'c9', hasMore: more };
    },
    'commit.copyHash': () => (copyFails ? { ok: false, error: 'no clipboard' } : { ok: true }),
    'repo.switch': () =>
      refuse ? { ok: false, message: 'local changes would be overwritten' } : { ok: true, message: 'Now on main' },
  });
});
beforeEach(async () => {
  refuse = false;
  copyFails = false;
  more = false;
  hold = undefined;
  commits = GRAPH;
  await panel.pick('api');
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const text = (): string => panel.document.body.textContent ?? '';
const label = (name: string): Element | null =>
  [...panel.document.querySelectorAll('.grow .ref')].find((r) => r.textContent === name) ?? null;
const button = (name: string): Element | null =>
  [...panel.document.querySelectorAll('.confirm button')].find((b) => b.textContent === name) ?? null;
const moreRefs = (): Element | null => panel.document.querySelector('.grow .ref-more');
const menuItem = (name: string): Element | null =>
  [...panel.document.querySelectorAll('.menu .menu-item')].find((b) => b.querySelector('.ref')?.textContent === name) ??
  null;
const shownTab = (): string | undefined => panel.document.querySelector<HTMLElement>('.tab.on')?.dataset.tab;

test('graph: a branch label asks before switching, without opening the commit', async () => {
  await panel.click(label('main'));
  assert.match(text(), /Switch to main\?/);
  assert.deepEqual(panel.requests('commit.detail'), []);
  await panel.click(button('Cancel'));
  assert.doesNotMatch(text(), /Switch to main\?/);
  assert.deepEqual(panel.requests('repo.switch'), []);
});

test('graph: confirming switches to the branch of the label and stays in Graph', async () => {
  await panel.click(label('main'));
  await panel.click(button('Switch'));
  assert.deepEqual(panel.requests('repo.switch'), [{ path: API, branch: 'main', remote: false }]);
  assert.match(text(), /Now on main/);
  assert.equal(shownTab(), 'graph');
});

test('graph: a remote branch label switches to the remote branch', async () => {
  await panel.click(moreRefs());
  await panel.click(menuItem('origin/main'));
  await panel.click(button('Switch'));
  assert.deepEqual(panel.requests('repo.switch'), [{ path: API, branch: 'origin/main', remote: true }]);
});

test('graph: a refused switch shows why and keeps asking', async () => {
  refuse = true;
  await panel.click(label('main'));
  await panel.click(button('Switch'));
  assert.match(text(), /local changes would be overwritten/);
  assert.match(text(), /Switch to main\?/);
});

test('graph: the current branch and tags are not buttons', () => {
  assert.equal(label('main')?.tagName, 'BUTTON');
  assert.equal(label('feat/auth-refresh')?.tagName, 'SPAN');
  assert.equal(label('v1.2.0')?.tagName, 'SPAN');
});

const showLongHistory = async (): Promise<void> => {
  more = true;
  await panel.pick('web');
  await panel.pick('api');
  panel.calls.length = 0;
};
const scrolled = (): HTMLElement => {
  const el = panel.document.querySelector<HTMLElement>('.gscroll');
  assert.ok(el !== null);
  return el;
};
const loadMore = (): Element | null =>
  [...panel.document.querySelectorAll('button')].find((b) => b.textContent === 'Load more') ?? null;

const bar = (): HTMLElement => {
  const el = panel.document.querySelector<HTMLElement>('.gframe > .gfoot');
  assert.ok(el !== null);
  return el;
};

test('graph: the load more button is in the bar under the graph, not in the scrolled part', async () => {
  await showLongHistory();
  const button = loadMore();
  assert.ok(button !== null);
  assert.equal(bar().contains(button), true);
  assert.equal(scrolled().contains(button), false);
});

test('graph: the bar says the history has ended only when nothing more can be loaded', async () => {
  assert.match(bar().textContent, /End of history/);
  await showLongHistory();
  assert.doesNotMatch(bar().textContent, /End of history/);
});

test('graph: while more history loads the button is busy and off, and the bar does not claim the end', async () => {
  await showLongHistory();
  let release = (): void => undefined;
  hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await panel.click(loadMore());
  const button = loadMore();
  assert.equal(button?.getAttribute('aria-busy'), 'true');
  assert.equal(button?.hasAttribute('disabled'), true);
  assert.doesNotMatch(bar().textContent, /End of history/);
  release();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(loadMore()?.getAttribute('aria-busy') ?? null, null);
});

test('graph: a reload that is not Load more leaves the button idle and usable', async () => {
  await showLongHistory();
  let release = (): void => undefined;
  hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await panel.click(panel.document.querySelector('.gtools button[aria-label="View"]'));
  await panel.click(panel.document.querySelector('.menu [role="menuitemcheckbox"]'));
  const button = loadMore();
  assert.ok(button !== null);
  assert.equal(button.getAttribute('aria-busy'), null);
  assert.equal(button.hasAttribute('disabled'), false);
  release();
  await new Promise((r) => setTimeout(r, 0));
  await panel.click(panel.document.querySelector('.gtools button[aria-label="View"]'));
  await panel.click(panel.document.querySelector('.menu [role="menuitemcheckbox"]'));
});

test('graph: the button says how many more it loads only in its tooltip, and the bar counts the commits loaded', async () => {
  await showLongHistory();
  assert.equal(loadMore()?.getAttribute('title'), 'Load 300 more commits');
  assert.match(bar().textContent, new RegExp(`${GRAPH.length} commits`));
});

test('graph: the bar counts one commit in the singular', async () => {
  commits = GRAPH.slice(0, 1);
  await panel.pick('web');
  await panel.pick('api');
  assert.equal(bar().querySelector('.gtotal')?.textContent, '1 commit');
});

test('graph: load more asks for a longer graph', async () => {
  await showLongHistory();
  await panel.click(loadMore());
  assert.deepEqual(panel.requests('repo.graph'), [{ path: API, limit: 600, remotes: true, branch: 'HEAD' }]);
});

test('graph: load more keeps the scroll position', async () => {
  await showLongHistory();
  scrolled().scrollTop = 40;
  await panel.click(loadMore());
  assert.equal(scrolled().scrollTop, 40);
});

test('graph: no load more button at the end of the history', () => {
  assert.equal(loadMore() === null, true);
});

const lanes = (): HTMLElement => panel.document.querySelector<HTMLElement>('.glanes')!;
const subjects = (): HTMLElement => panel.document.querySelector<HTMLElement>('.gsubjects')!;

test('graph: both graph columns keep their scroll position', async () => {
  await showLongHistory();
  lanes().scrollLeft = 30;
  subjects().scrollLeft = 50;
  await panel.click(loadMore());
  assert.equal(lanes().scrollLeft, 30);
  assert.equal(subjects().scrollLeft, 50);
});

test('graph: clicking a commit scrolls the graph to its node', async () => {
  lanes().scrollLeft = 0;
  const row = [...panel.document.querySelectorAll('.grow')].find(
    (r) => r.querySelector('.gsub')?.textContent === 'fix: keep the redirect after login',
  );
  const index = [...panel.document.querySelectorAll('.grow')].indexOf(row!);
  await panel.click(row ?? null);
  // happy-dom lays nothing out: the column has no width, so the node goes to its left edge.
  const node = [...lanes().querySelectorAll('circle.node')][index]!;
  assert.ok(Number(node.getAttribute('cx')) > 12);
  assert.equal(lanes().scrollLeft, Number(node.getAttribute('cx')));
});

test('graph: hovering a row highlights its lanes too', async () => {
  const row = panel.document.querySelector('.grow')!;
  const lane = panel.document.querySelector('.glane')!;
  row.dispatchEvent(new panel.document.defaultView!.Event('mouseenter'));
  assert.equal(lane.classList.contains('hover'), true);
  row.dispatchEvent(new panel.document.defaultView!.Event('mouseleave'));
  assert.equal(lane.classList.contains('hover'), false);
});

test('graph: pressing the lanes of a row opens its commit', async () => {
  await panel.click(panel.document.querySelectorAll('.glane')[1] ?? null);
  assert.equal(panel.requests('commit.detail').length, 1);
});

test('graph: a narrow graph has no column splitter, whatever width was saved', () => {
  assert.equal(panel.document.querySelector('.gsplit') === null, true);
  assert.notEqual(lanes().style.width, '120px');
});

const marked = (): number[] =>
  [...lanes().querySelectorAll('circle.node')].flatMap((c, i) => (c.classList.contains('sel') ? [i] : []));

test('graph: the node of the opened commit is emphasized, and no other', async () => {
  const rows = (): Element[] => [...panel.document.querySelectorAll('.grow')];
  await panel.click(rows()[2] ?? null);
  assert.deepEqual(marked(), [2]);
  await panel.click(rows()[4] ?? null);
  assert.deepEqual(marked(), [4]);
  await panel.click(panel.document.querySelector('.pane-commit button[aria-label="Close commit"]'));
  assert.deepEqual(marked(), []);
});

test("graph: the opened commit's node has a ring in its lane colour, and no other", async () => {
  const rows = (): Element[] => [...panel.document.querySelectorAll('.grow')];
  const rings = (): Element[] => [...lanes().querySelectorAll('circle.ring.sel')];
  await panel.click(rows()[2] ?? null);
  const node = [...lanes().querySelectorAll('circle.node')][2]!;
  assert.equal(rings().length, 1);
  assert.equal(rings()[0]?.getAttribute('stroke'), node.getAttribute('fill'));
  assert.equal(rings()[0]?.getAttribute('cx'), node.getAttribute('cx'));
  assert.equal(rings()[0]?.getAttribute('cy'), node.getAttribute('cy'));
  await panel.click(panel.document.querySelector('.pane-commit button[aria-label="Close commit"]'));
  assert.equal(rings().length, 0);
});

const rowOf = (subject: string): Element | undefined =>
  [...panel.document.querySelectorAll('.grow')].find((r) => r.querySelector('.gsub')?.textContent === subject);
const texts = (row: Element | undefined, selector: string): (string | null)[] =>
  [...(row?.querySelectorAll(selector) ?? [])].map((el) => el.textContent);

test('graph: the ref label comes before the subject', () => {
  const row = rowOf('feat: add the token store');
  assert.deepEqual(texts(row, '.ref, .gsub'), ['origin/feat/auth-refresh', 'feat: add the token store']);
});

test('graph: a commit with several refs shows one label and the count of the rest', () => {
  const row = rowOf("Merge branch 'fix/login-redirect'");
  assert.deepEqual(texts(row, '.ref'), ['main', '+1']);
});

test('graph: a ref in the more menu asks before switching, without opening the commit', async () => {
  await panel.click(moreRefs());
  await panel.click(menuItem('origin/main'));
  assert.match(text(), /Switch to origin\/main\?/);
  assert.equal(panel.document.querySelector('.menu') === null, true);
  assert.deepEqual(panel.requests('commit.detail'), []);
  await panel.click(button('Cancel'));
});

test('graph: a branch in the more menu shows its ref label and what pressing it does', async () => {
  await panel.click(moreRefs());
  const item = menuItem('origin/main');
  assert.equal(item?.querySelector('.ref.remote') === null, false);
  assert.equal(item?.querySelector('.desc')?.textContent, 'Switch');
});

test('graph: a tag in the more menu is not a button', async () => {
  commits = GRAPH.map((c) => (c.hash === 'c9' ? { ...c, refs: [...c.refs, { name: 'v2.0.0', kind: 'tag' }] } : c));
  await panel.pick('web');
  await panel.pick('api');
  await panel.click(moreRefs());
  assert.equal(panel.document.querySelector('.menu')?.textContent?.includes('v2.0.0'), true);
  assert.equal(menuItem('v2.0.0') === null, true);
});

test('graph: a commit row starts with the first 7 characters of its hash, before the refs and the subject', async () => {
  const full = (hash: string): string => hash.padEnd(40, 'f');
  commits = GRAPH.map((c) => ({ ...c, hash: full(c.hash), parents: c.parents.map(full) }));
  await panel.pick('web');
  await panel.pick('api');
  const rows = [...panel.document.querySelectorAll<HTMLElement>('.grow:not(.unc)')];
  assert.equal(rows.length, GRAPH.length);
  for (const [i, row] of rows.entries()) {
    assert.equal(row.querySelectorAll('.ghash').length, 1);
    const hash = row.querySelector('.ghash');
    assert.equal(row.firstElementChild === hash, true);
    assert.equal(hash?.textContent, commits[i]!.hash.slice(0, 7));
  }
});

const commitRow = (hash: string): Element | null => {
  const subject = GRAPH.find((c) => c.hash === hash)?.subject;
  return (
    [...panel.document.querySelectorAll('.grow')].find((r) => r.querySelector('.gsub')?.textContent === subject) ?? null
  );
};
const menuItems = (): string[] => [...panel.document.querySelectorAll('.menu-item')].map((b) => b.textContent ?? '');

test('graph: the commit row menu copies the full hash', async () => {
  await panel.fromMenu(commitRow('c7'), 'Copy Commit Hash');
  assert.deepEqual(panel.requests('commit.copyHash'), [{ path: API, hash: 'c7', form: 'full' }]);
});

test('graph: the commit row menu copies the short hash', async () => {
  await panel.fromMenu(commitRow('c7'), 'Copy Short Hash');
  assert.deepEqual(panel.requests('commit.copyHash'), [{ path: API, hash: 'c7', form: 'short' }]);
});

test('graph: the lane of a commit has the same copy menu as its row', async () => {
  const lane = panel.document.querySelector(`.glane[data-hash="c7"]`);
  await panel.fromMenu(lane, 'Copy Commit Hash');
  assert.deepEqual(panel.requests('commit.copyHash'), [{ path: API, hash: 'c7', form: 'full' }]);
});

test('graph: the uncommitted row has no copy menu', () => {
  const row = panel.document.querySelector('.grow.unc')!;
  row.dispatchEvent(new panel.document.defaultView!.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  assert.deepEqual(menuItems(), []);
});

test('graph: copying a hash does not open the commit', async () => {
  await panel.fromMenu(commitRow('c7'), 'Copy Commit Hash');
  assert.deepEqual(panel.requests('commit.detail'), []);
});

test('graph: a failed copy of a hash shows the error', async () => {
  copyFails = true;
  await panel.fromMenu(commitRow('c7'), 'Copy Commit Hash');
  assert.match(text(), /Copy commit hash: no clipboard/);
});

test('graph: the copy menu closes after an item is chosen', async () => {
  await panel.fromMenu(commitRow('c7'), 'Copy Short Hash');
  assert.deepEqual(menuItems(), []);
});

test('graph: the copy menu opens for the commit that was clicked', async () => {
  await panel.fromMenu(commitRow('c3'), 'Copy Commit Hash');
  assert.deepEqual(panel.requests('commit.copyHash'), [{ path: API, hash: 'c3', form: 'full' }]);
});
