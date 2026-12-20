import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { setFolds } from '../../src/core/repo/folds';

const key = fc.constantFrom('a', 'b', 'c', 'd', 'e');
const folds = fc.uniqueArray(fc.record({ key, openByDefault: fc.boolean() }), { selector: (f) => f.key });
const closed = fc.uniqueArray(key).map((keys) => new Set<string>(keys));

test('invariant: folds-set-only-their-own-state: setFolds: each given folder ends up as asked and every other key stays', () => {
  fc.assert(
    fc.property(closed, folds, fc.boolean(), (before, given, open) => {
      const after = setFolds(before, given, open);
      for (const f of given) assert.equal(f.openByDefault !== after.has(f.key), open);
      const named = new Set<string>(given.map((f) => f.key));
      const others = (set: ReadonlySet<string>): string[] => [...set].filter((k) => !named.has(k)).sort();
      assert.deepEqual(others(after), others(before));
    }),
  );
});
