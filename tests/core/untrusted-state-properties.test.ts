import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { Revocation } from '../../src/protocol/trust';

import { initialState, update, type Msg } from '../../src/core/panel/model';
import { untrustedShown } from '../../src/core/panel/untrusted';

const rule: fc.Arbitrary<Revocation> = fc.record({
  scope: fc.constantFrom('repo' as const, 'tree' as const),
  path: fc.constantFrom('/w/a', '/w/b', '/w/c'),
});
const msg: fc.Arbitrary<Msg> = fc.oneof(
  fc.array(rule, { maxLength: 3 }).map((rules): Msg => ({ type: 'revocationsLoaded', rules })),
  fc.constantFrom('invalid', 'denied').map((message): Msg => ({ type: 'revocationsFailed', message })),
  fc.constant<Msg>({ type: 'untrustedToggle' }),
);

test('invariant: untrusted-list-open-only-with-button: the list is open only while the header button is shown', () => {
  fc.assert(
    fc.property(fc.array(msg, { maxLength: 20 }), (msgs) => {
      let s = initialState;
      for (const m of msgs) {
        s = update(s, m);
        assert.ok(!s.untrustedOpen || untrustedShown(s));
      }
    }),
  );
});
