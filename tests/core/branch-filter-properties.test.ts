import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { filterBranches } from '../../src/core/panel/branch-filter';

const part = fc.string({ unit: fc.constantFrom('a', 'A', 'b', '/', '-'), maxLength: 5 });
const branches = fc.array(fc.record({ name: part }), { maxLength: 8 });

test('invariant: branch-filter-subset: the result is an order-preserving subset of the input', () => {
  fc.assert(
    fc.property(branches, part, (all, query) => {
      const found = filterBranches(all, query);
      // Each kept branch is found after the one kept before it.
      let from = 0;
      for (const b of found) {
        from = all.indexOf(b, from) + 1;
        assert.ok(from > 0, 'a branch out of order or not in the input');
      }
      const has = (name: string): boolean => name.toLowerCase().includes(query.toLowerCase());
      assert.deepEqual(
        found,
        all.filter((b) => has(b.name)),
      );
    }),
  );
});
