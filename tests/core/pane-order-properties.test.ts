import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { MOVABLE_PANES, movePane, parsePaneOrder, shiftPane, type MovablePane } from '../../src/core/panel/pane-order';

const pane = fc.constantFrom(...MOVABLE_PANES);
const order = fc.shuffledSubarray([...MOVABLE_PANES], { minLength: 3, maxLength: 3 });

const sorted = (ids: readonly MovablePane[]): readonly MovablePane[] => [...ids].sort();

test('invariant: pane-order-is-permutation: any saved value parses to each movable pane exactly once', () => {
  fc.assert(
    fc.property(fc.anything(), (raw) => {
      assert.deepEqual(sorted(parsePaneOrder(raw)), sorted(MOVABLE_PANES));
    }),
  );
});

test('invariant: pane-order-parse-idempotent: parsing a parsed order changes nothing', () => {
  fc.assert(
    fc.property(fc.anything(), (raw) => {
      const once = parsePaneOrder(raw);
      assert.deepEqual(parsePaneOrder(once), once);
    }),
  );
});

test('invariant: pane-move-keeps-panes: a move or a shift never adds, drops or repeats a pane', () => {
  fc.assert(
    fc.property(order, pane, pane, fc.constantFrom('up', 'down'), (current, from, to, direction) => {
      assert.deepEqual(sorted(movePane(current, from, to)), sorted(MOVABLE_PANES));
      assert.deepEqual(sorted(shiftPane(current, from, direction)), sorted(MOVABLE_PANES));
    }),
  );
});

test('invariant: pane-move-lands-on-target: the moved pane takes the place of its target', () => {
  fc.assert(
    fc.property(order, pane, pane, (current, from, to) => {
      assert.equal(movePane(current, from, to).indexOf(from), current.indexOf(to));
    }),
  );
});

test('invariant: pane-shift-roundtrip: moving a pane down and back up restores the order', () => {
  fc.assert(
    fc.property(order, pane, (current, id) => {
      fc.pre(current.indexOf(id) < current.length - 1);
      assert.deepEqual(shiftPane(shiftPane(current, id, 'down'), id, 'up'), current);
    }),
  );
});
