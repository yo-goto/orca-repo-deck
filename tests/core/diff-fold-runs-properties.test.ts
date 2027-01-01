import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  COLUMN_LIMITS,
  FOLD_STEP,
  MIN_FOLD_RUN,
  alignUnits,
  foldRuns,
  openAll,
  openPiece,
  piecesOf,
  refoldPiece,
  revealRun,
  type Piece,
  type Run,
} from '../../src/core/diff/fold-runs';

const blocks = fc.integer({ min: 0, max: 80 }).chain((count) =>
  fc.record({
    count: fc.constant(count),
    changed: count === 0 ? fc.constant<number[]>([]) : fc.uniqueArray(fc.integer({ min: 0, max: count - 1 })),
  }),
);

const foldedRuns = fc.record({
  start: fc.integer({ min: 0, max: 50 }),
  length: fc.integer({ min: MIN_FOLD_RUN, max: 60 }),
});

const covers = (runs: readonly Run[], start: number, end: number): boolean =>
  runs.length > 0 &&
  runs[0]?.start === start &&
  runs.at(-1)?.end === end &&
  runs.every((r, i) => r.start < r.end && (i === 0 || runs[i - 1]?.end === r.start));

test('invariant: fold-runs-cover-block: the runs tile the units in order, show every changed unit, and fold only runs that are long enough', () => {
  fc.assert(
    fc.property(blocks, ({ count, changed }) => {
      const runs = foldRuns({ count, changed });
      if (count === 0) return assert.deepEqual(runs, []);
      assert.ok(covers(runs, 0, count));
      assert.ok(runs.every((r, i) => i === 0 || runs[i - 1]?.folded !== r.folded));
      assert.ok(runs.filter((r) => r.folded).every((r) => r.end - r.start >= MIN_FOLD_RUN));
      assert.ok(changed.every((i) => runs.some((r) => !r.folded && r.start <= i && i < r.end)));
    }),
  );
});

test('invariant: fold-runs-reveal-keeps-units: opening a folded run keeps its units and leaves no folded rest shorter than the minimum', () => {
  fc.assert(
    fc.property(
      foldedRuns,
      fc.constantFrom('start', 'end', 'all'),
      fc.integer({ min: 1, max: FOLD_STEP * 2 }),
      ({ start, length }, edge, step) => {
        const run: Run = { folded: true, start, end: start + length };
        const runs = revealRun(run, { edge, step });
        assert.ok(covers(runs, run.start, run.end));
        assert.ok(runs.some((r) => !r.folded));
        assert.ok(runs.filter((r) => r.folded).every((r) => r.end - r.start >= MIN_FOLD_RUN));
        if (edge !== 'all') {
          const opened = runs.filter((r) => !r.folded).reduce((n, r) => n + r.end - r.start, 0);
          assert.ok(opened >= Math.min(step, length));
        }
      },
    ),
  );
});

// Two sides with the same number of unchanged units: between the unchanged ones, each side has some changed ones.
const sides = fc
  .integer({ min: 0, max: 8 })
  .chain((anchors) =>
    fc.array(fc.record({ before: fc.integer({ min: 0, max: 3 }), after: fc.integer({ min: 0, max: 3 }) }), {
      minLength: anchors + 1,
      maxLength: anchors + 1,
    }),
  )
  .map((gaps) => {
    const side = (pick: 'before' | 'after') => {
      const layout = gaps.flatMap((gap, k) => [
        ...Array.from({ length: gap[pick] }, () => true),
        ...(k < gaps.length - 1 ? [false] : []),
      ]);
      return { count: layout.length, changed: layout.flatMap((c, i) => (c ? [i] : [])) };
    };
    return { before: side('before'), after: side('after') };
  });

test('invariant: align-units-keep-order: every unit of each side stands in the list once, in order, and only the unchanged ones are paired by position', () => {
  fc.assert(
    fc.property(sides, (both) => {
      const units = alignUnits(both);
      assert.ok(units !== undefined);
      for (const key of ['before', 'after'] as const) {
        const seen: readonly number[] = units.flatMap((u) => (u[key] === undefined ? [] : [u[key]]));
        assert.deepEqual(
          seen,
          Array.from({ length: both[key].count }, (_, i) => i),
        );
      }
      assert.ok(
        units.every(
          (u) =>
            u.changed ===
            (u.before === undefined ||
              u.after === undefined ||
              both.before.changed.includes(u.before) ||
              both.after.changed.includes(u.after)),
        ),
      );
    }),
  );
});

// oxfmt-ignore
type Press =
  | { readonly kind: 'open'; readonly at: number; readonly edge: 'start' | 'end' | 'all' }
  | { readonly kind: 'refold'; readonly at: number }
  | { readonly kind: 'open-all' };

// oxfmt-ignore
const presses = fc.array(
  fc.oneof(
    fc.record({ kind: fc.constant('open' as const), at: fc.nat(10), edge: fc.constantFrom('start' as const, 'end' as const, 'all' as const) }),
    fc.record({ kind: fc.constant('refold' as const), at: fc.nat(10) }),
    fc.constant({ kind: 'open-all' as const }),
  ),
  { maxLength: 12 },
);

const press = (pieces: readonly Piece[], action: Press): readonly Piece[] => {
  const at = 'at' in action ? action.at % Math.max(pieces.length, 1) : 0;
  if (action.kind === 'open-all') return openAll(pieces);
  if (action.kind === 'refold') return refoldPiece(pieces, at);
  return openPiece(pieces, at, { edge: action.edge, step: FOLD_STEP });
};

test('invariant: fold-pieces-stay-tiled: whatever is pressed, the pieces keep tiling the units, and a fold is never shorter than the minimum', () => {
  fc.assert(
    fc.property(blocks, presses, ({ count, changed }, actions) => {
      fc.pre(count > 0);
      const pieces = actions.reduce(press, piecesOf(foldRuns({ count, changed })));
      assert.ok(covers(pieces, 0, count));
      assert.ok(pieces.filter((p) => p.folded).every((p) => p.end - p.start >= MIN_FOLD_RUN && p.origin !== undefined));
      assert.ok(changed.every((i) => pieces.some((p) => !p.folded && p.start <= i && i < p.end)));
    }),
  );
});

test('invariant: fold-pieces-refold-to-start: folding every origin again gives back the first state', () => {
  fc.assert(
    fc.property(blocks, presses, ({ count, changed }, actions) => {
      fc.pre(count > 0);
      const first = piecesOf(foldRuns({ count, changed }));
      const pieces = actions.reduce(press, first);
      const folded = pieces.reduce<readonly Piece[]>((acc, _, i) => refoldPiece(acc, i), pieces);
      assert.deepEqual(
        folded.filter((p) => p.origin !== undefined),
        first.filter((p) => p.origin !== undefined),
      );
    }),
  );
});

test('invariant: fold-runs-keep-pinned: a pinned unit is never folded, and the limits of the columns still tile the units and show the changed ones', () => {
  fc.assert(
    fc.property(blocks, ({ count, changed }) => {
      const runs = foldRuns({ count, changed, pinned: [0], limits: COLUMN_LIMITS });
      if (count === 0) return assert.deepEqual(runs, []);
      assert.ok(covers(runs, 0, count));
      assert.ok(runs.every((r) => !r.folded || r.start > 0));
      assert.ok(runs.filter((r) => r.folded).every((r) => r.end - r.start >= COLUMN_LIMITS.minRun));
      assert.ok(changed.every((i) => runs.some((r) => !r.folded && r.start <= i && i < r.end)));
    }),
  );
});
