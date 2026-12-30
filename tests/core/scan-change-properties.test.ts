import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { RepoStatus } from '../../src/protocol/protocol';

import { scanReport } from '../../src/core/repo/scan-change';

const PATHS = ['/w/a', '/w/b', '/w/c', '/w/d'] as const;
const status = fc.oneof(
  fc.record({
    ahead: fc.constantFrom(0, 1),
    staged: fc.constantFrom(0, 2),
    branch: fc.constantFrom('main', 'dev'),
  }),
  fc.constant('error' as const),
);
const list = fc
  .uniqueArray(fc.constantFrom(...PATHS), { maxLength: 4 })
  .chain((paths) => fc.tuple(...paths.map((p) => status.map((s): RepoStatus => repoOf(p, s)))));

const repoOf = (path: string, s: { ahead: number; staged: number; branch: string } | 'error'): RepoStatus =>
  s === 'error'
    ? { name: path, path, error: 'fatal' }
    : {
        name: path,
        path,
        detached: false,
        unstaged: 0,
        untracked: 0,
        conflicts: 0,
        stash: 0,
        behind: 0,
        lastCommitSubject: '',
        linkedWorktree: false,
        ...s,
      };

test('invariant: scan-report-silent-iff-same: a scan says nothing exactly when the same repos have the same status and all were asked', () => {
  fc.assert(
    fc.property(list, list, fc.constantFrom(0, 1), (before, after, unread) => {
      const same =
        before.length === after.length &&
        before.every((b) => {
          const a = after.find((r) => r.path === b.path);
          return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
        });
      assert.equal(scanReport(before, after, unread) === undefined, same && unread === 0);
    }),
  );
});

test('invariant: scan-report-counts-add-up: repos made and repos gone follow the paths alone', () => {
  fc.assert(
    fc.property(list, list, (before, after) => {
      const report = scanReport(before, after, 0);
      const was = new Set(before.map((r) => r.path));
      const now = new Set(after.map((r) => r.path));
      assert.equal(report?.change.added ?? 0, after.filter((r) => !was.has(r.path)).length);
      assert.equal(report?.change.removed ?? 0, before.filter((r) => !now.has(r.path)).length);
    }),
  );
});
