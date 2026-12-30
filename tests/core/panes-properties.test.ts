import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { MOVABLE_PANES, type MovablePane } from '../../src/core/panel/pane-order';
import { PANE_KEYS, paneLayout, type PaneInput, type PaneSize } from '../../src/core/panel/panes';
import { PANE_MAX, PANE_MIN } from '../../src/core/panel/prefs';

const share = fc.double({ min: PANE_MIN, max: PANE_MAX, noNaN: true });

const inputs: fc.Arbitrary<PaneInput> = fc.record({
  order: fc.shuffledSubarray([...MOVABLE_PANES], { minLength: 3, maxLength: 3 }),
  closed: fc.subarray(Object.values(PANE_KEYS)).map((keys) => new Set<string>(keys)),
  hasRepo: fc.boolean(),
  hasCommit: fc.boolean(),
  reposR: share,
  bookmarksR: share,
  paneR: share,
});

const isOpen = (size: PaneSize | undefined): boolean => size !== undefined && size.type !== 'collapsed';

test('invariant: panes-open-fill-height: open panes never leave the height unused: one of them fills it', () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const { repos, bookmarks, repo, commit } = paneLayout(input);
      const open = [repos, bookmarks, repo, commit].filter(isOpen);
      assert.equal(
        open.length > 0,
        open.some((size) => size?.type === 'fill'),
      );
    }),
  );
});

test('invariant: panes-below-repos-split-exactly: filling panes below the repositories split exactly the height left', () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const { repo, commit } = paneLayout(input);
      const weights = [repo, commit].flatMap((size) => (size?.type === 'fill' ? [size.weight] : []));
      if (weights.length > 0) assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-9);
    }),
  );
});

test('invariant: panes-collapsed-iff-closed: a pane is collapsed exactly when its key is closed', () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const layout = paneLayout(input);
      for (const [id, key] of [
        ['repos', PANE_KEYS.repos],
        ['bookmarks', PANE_KEYS.bookmarks],
        ['repo', PANE_KEYS.repo],
        ['commit', PANE_KEYS.commit],
      ] as const) {
        const size = layout[id];
        if (size) assert.equal(size.type === 'collapsed', input.closed.has(key));
      }
    }),
  );
});

test('invariant: panes-splitter-between-open-only: a splitter sits only on an open pane, facing an open pane', () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const { order } = input;
      const layout = paneLayout(input);
      const sizeOf: Readonly<Record<MovablePane, PaneSize | undefined>> = {
        repos: layout.repos,
        bookmarks: layout.bookmarks,
        repo: layout.repo,
      };
      for (const [id, side] of Object.entries(layout.splitters)) {
        const pane = MOVABLE_PANES.find((p) => p === id);
        assert.ok(pane !== undefined && sizeOf[pane]?.type === 'fit');
        const at = order.indexOf(pane);
        const facing = side === 'below' ? order.slice(at + 1) : order.slice(0, at);
        assert.ok(facing.some((other) => isOpen(sizeOf[other])));
      }
      assert.equal(layout.commitSplitter, isOpen(layout.repo) && isOpen(layout.commit));
    }),
  );
});

test('invariant: panes-order-keeps-sizes: while the repo or commit pane is open, the order of the panes changes no size', () => {
  fc.assert(
    fc.property(inputs, (input) => {
      const sizes = (order: PaneInput['order']) => {
        const { repos, bookmarks, repo, commit } = paneLayout({ ...input, order });
        return [repos, bookmarks, repo, commit];
      };
      const { repo, commit } = paneLayout(input);
      fc.pre(isOpen(repo) || isOpen(commit));
      assert.deepEqual(sizes(input.order), sizes(MOVABLE_PANES));
    }),
  );
});
