import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { untrustedRows } from '../../src/core/panel/untrusted';

const RULES: readonly Revocation[] = [
  { scope: 'repo', path: '/w/old-experiment' },
  { scope: 'tree', path: '/w/vendor' },
  {
    scope: 'repository',
    path: '/w/sample-app',
    commonDir: '/w/sample-app/.git',
    worktrees: ['/w/sample-app', '/tmp/sample-app-hotfix'],
  },
];

test('untrusted rows: one row per rule with its scope and target', () => {
  const rows = untrustedRows(RULES);
  assert.deepEqual(
    rows.map((r) => [r.name, r.path, r.rule.scope]),
    [
      ['old-experiment', '/w/old-experiment', 'repo'],
      ['vendor', '/w/vendor', 'tree'],
      ['sample-app', '/w/sample-app', 'repository'],
    ],
  );
});

test('untrusted rows: a repository rule lists its candidate worktrees, the others have none', () => {
  const rows = untrustedRows(RULES);
  assert.deepEqual(
    rows.map((r) => r.worktrees),
    [[], [], ['/w/sample-app', '/tmp/sample-app-hotfix']],
  );
});

test('untrusted rows: a repository rule without candidates has no worktrees', () => {
  const [row] = untrustedRows([{ scope: 'repository', path: '/w/a', commonDir: '/w/a/.git' }]);
  assert.deepEqual(row?.worktrees, []);
});

test('untrusted rows: no rules, no rows', () => {
  assert.deepEqual(untrustedRows([]), []);
});

test('untrusted rows: the same path under two scopes gives two rows with different keys', () => {
  const rows = untrustedRows([
    { scope: 'repo', path: '/w/a' },
    { scope: 'tree', path: '/w/a' },
  ]);
  assert.equal(new Set(rows.map((r) => r.key)).size, 2);
});
