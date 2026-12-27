import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { untrustedRows } from '../../src/core/panel/untrusted';

const path = fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 4 }).map((s) => '/' + s.join('/'));
const rule: fc.Arbitrary<Revocation> = fc.oneof(
  fc.record({ scope: fc.constantFrom('repo' as const, 'tree' as const), path }),
  fc.record({
    scope: fc.constant('repository' as const),
    path,
    commonDir: path,
    worktrees: fc.array(path, { maxLength: 3 }),
  }),
);
const rules = fc.uniqueArray(rule, { selector: (r) => `${r.scope}:${r.path}`, maxLength: 8 });

test('invariant: untrusted-rows-one-per-rule-in-order: each stored rule gives one row, in the order it is stored', () => {
  fc.assert(
    fc.property(rules, (list) => {
      const rows = untrustedRows(list);
      assert.deepEqual(
        rows.map((r) => r.rule),
        list,
      );
      assert.equal(new Set(rows.map((r) => r.key)).size, list.length);
    }),
  );
});
