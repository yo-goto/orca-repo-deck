import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  DEFAULT_PANE_ORDER,
  isDefaultPaneOrder,
  isMovablePane,
  movePane,
  paneDropSide,
  parsePaneOrder,
  shiftPane,
} from '../../src/core/panel/pane-order';

test('pane order: the default is Repositories, Bookmarks, Details', () => {
  assert.deepEqual(DEFAULT_PANE_ORDER, ['repos', 'bookmarks', 'repo']);
});

test('pane order: a saved order survives parsing', () => {
  assert.deepEqual(parsePaneOrder(['repo', 'repos', 'bookmarks']), ['repo', 'repos', 'bookmarks']);
});

test('pane order: unknown or missing ids fall back to the default', () => {
  assert.deepEqual(parsePaneOrder(['repo', 'commit', null, 'repo', 'x']), ['repo', 'repos', 'bookmarks']);
  assert.deepEqual(parsePaneOrder(undefined), DEFAULT_PANE_ORDER);
  assert.deepEqual(parsePaneOrder('repo'), DEFAULT_PANE_ORDER);
});

test('pane order: moving a pane below Details puts it there and keeps the others in order', () => {
  assert.deepEqual(movePane(DEFAULT_PANE_ORDER, 'bookmarks', 'repo'), ['repos', 'repo', 'bookmarks']);
  assert.deepEqual(movePane(DEFAULT_PANE_ORDER, 'repo', 'repos'), ['repo', 'repos', 'bookmarks']);
});

test('pane order: moving onto itself changes nothing', () => {
  assert.equal(movePane(DEFAULT_PANE_ORDER, 'repo', 'repo'), DEFAULT_PANE_ORDER);
});

test('pane order: the drop marker points to the edge the pane is inserted at', () => {
  assert.equal(paneDropSide(DEFAULT_PANE_ORDER, 'bookmarks', 'repo'), 'after');
  assert.equal(paneDropSide(DEFAULT_PANE_ORDER, 'repo', 'repos'), 'before');
  assert.equal(paneDropSide(DEFAULT_PANE_ORDER, 'repo', 'repo'), undefined);
  assert.equal(paneDropSide(DEFAULT_PANE_ORDER, 'repos', 'bookmarks'), 'after');
});

test('pane order: move up and down swap with the neighbour, and do nothing at the ends', () => {
  assert.deepEqual(shiftPane(DEFAULT_PANE_ORDER, 'bookmarks', 'down'), ['repos', 'repo', 'bookmarks']);
  assert.deepEqual(shiftPane(DEFAULT_PANE_ORDER, 'bookmarks', 'up'), ['bookmarks', 'repos', 'repo']);
  assert.equal(shiftPane(DEFAULT_PANE_ORDER, 'repos', 'up'), DEFAULT_PANE_ORDER);
  assert.equal(shiftPane(DEFAULT_PANE_ORDER, 'repo', 'down'), DEFAULT_PANE_ORDER);
});

test('pane order: only the default order counts as default', () => {
  assert.equal(isDefaultPaneOrder(DEFAULT_PANE_ORDER), true);
  assert.equal(isDefaultPaneOrder(['repos', 'repo', 'bookmarks']), false);
});

test('pane order: an order missing a pane is not the default', () => {
  assert.equal(isDefaultPaneOrder(['repos', 'bookmarks']), false);
});

test('pane order: only the three movable panes are movable, not the commit pane', () => {
  assert.deepEqual(['repos', 'bookmarks', 'repo', 'commit', 'x'].map(isMovablePane), [true, true, true, false, false]);
});

test('pane order: a pane or target missing from the order changes nothing', () => {
  const partial = ['repos', 'repo'] as const;
  assert.equal(movePane(partial, 'bookmarks', 'repos'), partial);
  assert.equal(movePane(partial, 'repos', 'bookmarks'), partial);
  assert.equal(paneDropSide(partial, 'bookmarks', 'repos'), undefined);
  assert.equal(paneDropSide(partial, 'repos', 'bookmarks'), undefined);
});
