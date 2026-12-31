import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { attentionParts } from '../../src/core/panel/present';

const count = fc.nat();

test('invariant: present-routine-state-keeps-attention-parts: attentionParts: routine state and total do not affect attention parts', () => {
  fc.assert(
    fc.property(
      fc.record({ total: count, dirty: count, behind: count, ahead: count, branches: count }),
      count,
      count,
      (routine, errors, conflicts) => {
        const exceptions = { errors, conflicts };
        const baseline = { total: 0, dirty: 0, behind: 0, ahead: 0, branches: 0 };
        assert.deepEqual(attentionParts({ ...routine, ...exceptions }), attentionParts({ ...baseline, ...exceptions }));
      },
    ),
  );
});
