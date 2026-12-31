import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { GraphCommit } from '../../src/protocol/protocol';

import { graphMatches, stepMatch } from '../../src/core/graph/search';

const text = fc.string({ unit: fc.constantFrom('a', 'A', 'b', ' ', 'f', '1'), maxLength: 6 });
const commits = fc.array(
  fc
    .record({ hash: text, subject: text })
    .map(({ hash, subject }): GraphCommit => ({ hash, subject, author: 'x', at: 0, parents: [], refs: [] })),
  { maxLength: 8 },
);

test('invariant: graph-search-matches-hash-and-message: a commit matches when every word is in its hash or message', () => {
  fc.assert(
    fc.property(commits, text, (all, query) => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const expected = all.flatMap((c, i) => {
        const haystack = `${c.hash} ${c.subject}`.toLowerCase();
        return words.length > 0 && words.every((w) => haystack.includes(w)) ? [i] : [];
      });
      assert.deepEqual(graphMatches(all, query), expected);
    }),
  );
});

test('invariant: graph-search-step-stays-in-range: stepping lands on a match, and back undoes forward', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 20 }), fc.nat(19), (count, at) => {
      const current = at % count;
      const next = stepMatch({ count, current, direction: 'next' });
      assert.ok(next !== undefined && next >= 0 && next < count);
      assert.equal(stepMatch({ count, current: next, direction: 'previous' }), current);
    }),
  );
});
