import assert from 'node:assert/strict';
import { test } from 'vitest';

import { DEFAULT_PANE_ORDER } from '../../src/core/panel/pane-order';
import { PANE_KEYS, paneLayout, type PaneInput } from '../../src/core/panel/panes';

const input = (over: Partial<PaneInput> = {}): PaneInput => ({
  order: DEFAULT_PANE_ORDER,
  closed: new Set(),
  hasRepo: false,
  hasCommit: false,
  reposR: 0.4,
  bookmarksR: 0.3,
  paneR: 0.6,
  ...over,
});

test('without a selected repo the bookmarks pane takes the height the repositories leave', () => {
  assert.deepEqual(paneLayout(input()), {
    repos: { type: 'fit', maxShare: 0.4 },
    bookmarks: { type: 'fill', weight: 1 },
    repo: undefined,
    commit: undefined,
    splitters: { repos: 'below' },
    commitSplitter: false,
  });
});

test('with a selected repo the repositories pane only fits its rows, up to its share', () => {
  assert.deepEqual(paneLayout(input({ hasRepo: true })), {
    repos: { type: 'fit', maxShare: 0.4 },
    bookmarks: { type: 'fit', maxShare: 0.3 },
    repo: { type: 'fill', weight: 1 },
    commit: undefined,
    splitters: { repos: 'below', bookmarks: 'below' },
    commitSplitter: false,
  });
});

test('an open commit shares the height left with the repo pane', () => {
  const layout = paneLayout(input({ hasRepo: true, hasCommit: true, paneR: 0.75 }));
  assert.deepEqual(layout.repo, { type: 'fill', weight: 0.75 });
  assert.deepEqual(layout.commit, { type: 'fill', weight: 0.25 });
  assert.equal(layout.commitSplitter, true);
});

test('there is no commit pane without a repo', () => {
  assert.equal(paneLayout(input({ hasCommit: true })).commit, undefined);
});

test('a collapsed pane leaves its height to the others and loses its splitter', () => {
  const closed = new Set([PANE_KEYS.repo]);
  const layout = paneLayout(input({ hasRepo: true, hasCommit: true, closed }));
  assert.deepEqual(layout.repo, { type: 'collapsed' });
  assert.deepEqual(layout.commit, { type: 'fill', weight: 1 });
  // The repositories and the open bookmarks pane still have a boundary between them.
  assert.deepEqual([layout.splitters, layout.commitSplitter], [{ repos: 'below' }, false]);
});

test('the repositories pane takes the whole height when the others are collapsed', () => {
  const closed = new Set([PANE_KEYS.repo, PANE_KEYS.bookmarks]);
  assert.deepEqual(paneLayout(input({ hasRepo: true, closed })).repos, { type: 'fill', weight: 1 });
});

test('a collapsed bookmarks pane leaves the splitter of the repositories with the repo pane', () => {
  const closed = new Set([PANE_KEYS.bookmarks]);
  const layout = paneLayout(input({ hasRepo: true, closed }));
  assert.deepEqual(layout.bookmarks, { type: 'collapsed' });
  assert.deepEqual(layout.splitters, { repos: 'below' });
});

test('a pane moved below Details still fits its rows, and its splitter faces Details', () => {
  const layout = paneLayout(input({ hasRepo: true, order: ['repos', 'repo', 'bookmarks'] }));
  assert.deepEqual(layout.bookmarks, { type: 'fit', maxShare: 0.3 });
  assert.deepEqual(layout.repo, { type: 'fill', weight: 1 });
  assert.deepEqual(layout.splitters, { repos: 'below', bookmarks: 'above' });
});

test('with Details first, both panes below it have their splitter above them', () => {
  const layout = paneLayout(input({ hasRepo: true, order: ['repo', 'repos', 'bookmarks'] }));
  assert.deepEqual(layout.splitters, { repos: 'above', bookmarks: 'above' });
});

test('without a selected repo the last open pane in the order takes the height', () => {
  const layout = paneLayout(input({ order: ['bookmarks', 'repo', 'repos'] }));
  assert.deepEqual(layout.repos, { type: 'fill', weight: 1 });
  assert.deepEqual(layout.bookmarks, { type: 'fit', maxShare: 0.3 });
  assert.deepEqual(layout.splitters, { bookmarks: 'below' });
});

test('the commit pane stays right below Details wherever Details is, with the same split', () => {
  const layout = paneLayout(
    input({ hasRepo: true, hasCommit: true, paneR: 0.75, order: ['repos', 'repo', 'bookmarks'] }),
  );
  assert.deepEqual(layout.repo, { type: 'fill', weight: 0.75 });
  assert.deepEqual(layout.commit, { type: 'fill', weight: 0.25 });
  assert.equal(layout.commitSplitter, true);
});

// The keys are stored with the view: renaming one opens the panes users collapsed.
test('the collapsed panes are stored under these keys', () => {
  assert.deepEqual(PANE_KEYS, {
    repos: 'pane:repos',
    bookmarks: 'pane:bookmarks',
    repo: 'pane:repo',
    commit: 'pane:commit',
  });
});
