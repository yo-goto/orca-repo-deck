import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { ReviewThread, ThreadPlace } from '../../src/protocol/protocol';

import { parseUnified } from '../../src/core/diff/diff';
import { placeThreads } from '../../src/core/pr-threads';

const place: fc.Arbitrary<ThreadPlace> = fc.oneof(
  fc.record({
    type: fc.constant('lines' as const),
    side: fc.constantFrom('old' as const, 'new' as const),
    line: fc.integer({ min: 1, max: 15 }),
  }),
  fc.constant({ type: 'file' as const }),
  fc.constant({ type: 'none' as const }),
);

const threads = fc.array(place, { maxLength: 8 }).map((places) =>
  places.map((p, i): ReviewThread => ({
    id: `T${i}`,
    path: 'a',
    place: p,
    resolved: false,
    outdated: false,
    comments: [],
    omitted: 0,
  })),
);

const marks = fc.array(fc.constantFrom(' ', '-', '+'), { minLength: 1, maxLength: 12 });

test('invariant: diff-threads-placed-once: every thread is shown once, under its own line or at the top', () => {
  fc.assert(
    fc.property(threads, marks, (list, body) => {
      const { rows } = parseUnified(`@@ -3 +5 @@\n${body.map((mark, i) => `${mark}line ${i}`).join('\n')}`);
      const { top, lines } = placeThreads(list, rows);
      const shown = [...top, ...lines.flatMap((l) => l.threads)].map((t) => t.id);
      assert.deepEqual([...shown].sort(), list.map((t) => t.id).sort());
      for (const l of lines) {
        assert.ok(rows.some((r) => (l.side === 'old' ? r.oldNo : r.newNo) === l.line));
        for (const t of l.threads)
          assert.ok(t.place.type === 'lines' && t.place.side === l.side && t.place.line === l.line);
      }
      assert.equal(new Set(lines.map((l) => `${l.side}${l.line}`)).size, lines.length);
    }),
  );
});
