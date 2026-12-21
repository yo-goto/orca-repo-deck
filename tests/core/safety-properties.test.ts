import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { riskyConfigKeys, riskySubmoduleKeys } from '../../src/core/git/safety';

const entry = fc.record({
  scope: fc.constantFrom('local', 'worktree', 'global', 'command'),
  key: fc.constantFrom('core.worktree', 'core.sshcommand', 'filter.x.clean', 'core.bare'),
  value: fc.option(fc.string(), { nil: undefined }),
});

test('invariant: submodule-exempts-only-own-worktree: nothing but core.worktree is ever excused', () => {
  fc.assert(
    fc.property(fc.array(entry), fc.boolean(), (entries, owns) => {
      const all = riskyConfigKeys(entries);
      const got = riskySubmoduleKeys(entries, () => owns);
      assert.ok(got.every((key) => all.includes(key)));
      assert.deepEqual(
        got.filter((key) => key !== 'core.worktree'),
        all.filter((key) => key !== 'core.worktree'),
      );
      if (!owns) assert.deepEqual(got, all);
    }),
  );
});
