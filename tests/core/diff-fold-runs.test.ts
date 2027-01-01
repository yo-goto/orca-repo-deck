import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  FOLD_CONTEXT,
  FOLD_STEP,
  MIN_FOLD_RUN,
  MIN_FOLD_UNITS,
  COLUMN_LIMITS,
  alignUnits,
  canStep,
  foldRuns,
  openAll,
  openPiece,
  piecesOf,
  refoldPiece,
  revealRun,
  type Run,
  type Unit,
} from '../../src/core/diff/fold-runs';

const shape = (runs: readonly Run[]): string[] => runs.map((r) => `${r.folded ? 'fold' : 'show'}:${r.start}-${r.end}`);

test('fold runs: keeps the units around a change and folds the rest of a long block', () => {
  const runs = foldRuns({ count: 24, changed: [11] });
  assert.deepEqual(shape(runs), [
    `fold:0-${11 - FOLD_CONTEXT}`,
    `show:${11 - FOLD_CONTEXT}-${11 + FOLD_CONTEXT + 1}`,
    `fold:${11 + FOLD_CONTEXT + 1}-24`,
  ]);
});

test('fold runs: shows a block shorter than the minimum whole', () => {
  const runs = foldRuns({ count: MIN_FOLD_UNITS - 1, changed: [5] });
  assert.deepEqual(shape(runs), [`show:0-${MIN_FOLD_UNITS - 1}`]);
});

test('fold runs: folds a block that has exactly the minimum number of units', () => {
  const runs = foldRuns({ count: MIN_FOLD_UNITS, changed: [0] });
  assert.ok(runs.some((r) => r.folded));
});

test('fold runs: shows a run that is shorter than the minimum instead of folding it', () => {
  // Changes at 2 and 2 + CONTEXT + 1 + (MIN_FOLD_RUN - 1) leave a gap of MIN_FOLD_RUN - 1 units between them.
  const second = 2 + 2 * FOLD_CONTEXT + 1 + (MIN_FOLD_RUN - 1);
  const runs = foldRuns({ count: 40, changed: [2, second] });
  assert.ok(runs.every((r) => !r.folded || r.end - r.start >= MIN_FOLD_RUN));
  assert.ok(runs.some((r) => !r.folded && r.start <= 2 && r.end > second));
});

test('fold runs: folds a run of exactly the minimum length between two changes', () => {
  const second = 2 + 2 * FOLD_CONTEXT + 1 + MIN_FOLD_RUN;
  const runs = foldRuns({ count: 40, changed: [2, second] });
  assert.ok(runs.some((r) => r.folded && r.end - r.start === MIN_FOLD_RUN && r.start > 2 && r.end <= second));
});

test('fold runs: folds the gap between two changes that is long enough', () => {
  const runs = foldRuns({ count: 60, changed: [10, 40] });
  assert.equal(runs.filter((r) => r.folded).length, 3);
});

test('fold runs: shows everything when every unit changed', () => {
  assert.deepEqual(shape(foldRuns({ count: 20, changed: Array.from({ length: 20 }, (_, i) => i) })), ['show:0-20']);
});

test('fold runs: shows a block with no unit changed whole', () => {
  assert.deepEqual(shape(foldRuns({ count: 30, changed: [] })), ['show:0-30']);
});

test('fold runs: returns no runs for an empty block', () => {
  assert.deepEqual(foldRuns({ count: 0, changed: [] }), []);
});

test('reveal run: opens the units at the chosen edge first, a step at a time', () => {
  const run: Run = { folded: true, start: 20, end: 40 };
  assert.deepEqual(shape(revealRun(run, { edge: 'end', step: FOLD_STEP })), ['fold:20-35', 'show:35-40']);
  assert.deepEqual(shape(revealRun(run, { edge: 'start', step: FOLD_STEP })), ['show:20-25', 'fold:25-40']);
});

test('reveal run: opens the whole run when no more than a step is left', () => {
  const run: Run = { folded: true, start: 4, end: 4 + FOLD_STEP };
  assert.deepEqual(shape(revealRun(run, { edge: 'start', step: FOLD_STEP })), [`show:4-${4 + FOLD_STEP}`]);
});

test('reveal run: opens the rest too when fewer than the minimum run would stay folded', () => {
  const end = FOLD_STEP + MIN_FOLD_RUN - 1;
  const run: Run = { folded: true, start: 0, end };
  assert.deepEqual(shape(revealRun(run, { edge: 'start', step: FOLD_STEP })), [`show:0-${end}`]);
});

test('reveal run: keeps a rest of exactly the minimum run folded', () => {
  const end = FOLD_STEP + MIN_FOLD_RUN;
  const run: Run = { folded: true, start: 0, end };
  assert.deepEqual(shape(revealRun(run, { edge: 'start', step: FOLD_STEP })), [
    `show:0-${FOLD_STEP}`,
    `fold:${FOLD_STEP}-${end}`,
  ]);
});

test('reveal run: opens the whole run for "all"', () => {
  const run: Run = { folded: true, start: 3, end: 30 };
  assert.deepEqual(shape(revealRun(run, { edge: 'all', step: FOLD_STEP })), ['show:3-30']);
});

const unitShape = (units: readonly Unit[] | undefined): string[] | undefined =>
  units?.map((u) => `${u.before ?? '-'}/${u.after ?? '-'}${u.changed ? '*' : ''}`);

test('align units: pairs the rows of two untouched sides one to one', () => {
  const units = alignUnits({ before: { count: 3, changed: [] }, after: { count: 3, changed: [] } });
  assert.deepEqual(unitShape(units), ['0/0', '1/1', '2/2']);
});

test('align units: pairs a row edited in place', () => {
  const units = alignUnits({ before: { count: 4, changed: [2] }, after: { count: 4, changed: [2] } });
  assert.deepEqual(unitShape(units), ['0/0', '1/1', '2/2*', '3/3']);
});

test('align units: leaves a deleted row without a partner and keeps the later rows paired', () => {
  const units = alignUnits({ before: { count: 5, changed: [2] }, after: { count: 4, changed: [] } });
  assert.deepEqual(unitShape(units), ['0/0', '1/1', '2/-*', '3/2', '4/3']);
});

test('align units: pairs rows changed on both sides between the same unchanged rows, and leaves the rest alone', () => {
  const units = alignUnits({ before: { count: 4, changed: [2] }, after: { count: 5, changed: [2, 3] } });
  assert.deepEqual(unitShape(units), ['0/0', '1/1', '2/2*', '-/3*', '3/4']);
});

test('align units: gives up when the two sides have different numbers of unchanged rows', () => {
  assert.equal(alignUnits({ before: { count: 3, changed: [] }, after: { count: 4, changed: [] } }), undefined);
});

const initial = piecesOf(foldRuns({ count: 60, changed: [10, 40] }));

test('pieces: tag each folded run with its place among the folds, and leave shown runs without one', () => {
  assert.deepEqual(
    initial.filter((p) => p.folded).map((p) => p.origin),
    [0, 1, 2],
  );
  assert.ok(initial.filter((p) => !p.folded).every((p) => p.origin === undefined));
});

test('open piece: opens a step of one fold and keeps the origin of what it opened', () => {
  const middle = initial.findIndex((p) => p.folded && p.start > 10);
  const piece = initial[middle]!;
  const after = openPiece(initial, middle, { edge: 'end', step: FOLD_STEP });
  const at = after.filter((p) => p.origin === piece.origin);
  assert.deepEqual(
    at.map((p) => [p.folded, p.start, p.end]),
    [
      [true, piece.start, piece.end - FOLD_STEP],
      [false, piece.end - FOLD_STEP, piece.end],
    ],
  );
});

test('open piece: joins what two presses opened into one shown run', () => {
  const middle = initial.findIndex((p) => p.folded && p.start > 10);
  const once = openPiece(initial, middle, { edge: 'end', step: FOLD_STEP });
  const reopened = once.findIndex((p) => p.folded && p.origin === initial[middle]?.origin);
  const twice = openPiece(once, reopened, { edge: 'end', step: FOLD_STEP });
  const shown = twice.filter((p) => !p.folded && p.origin === initial[middle]?.origin);
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.end - shown[0]!.start, 2 * FOLD_STEP);
});

test('refold piece: puts what a fold opened back into the fold it came from', () => {
  const middle = initial.findIndex((p) => p.folded && p.start > 10);
  const once = openPiece(initial, middle, { edge: 'start', step: FOLD_STEP });
  const shown = once.findIndex((p) => !p.folded && p.origin === initial[middle]?.origin);
  assert.deepEqual(refoldPiece(once, shown), initial);
});

test('open all: opens every fold and keeps their origins so that each can be folded again', () => {
  const opened = openAll(initial);
  assert.ok(opened.every((p) => !p.folded));
  const folds = initial.filter((p) => p.folded);
  assert.deepEqual(
    opened.filter((p) => p.origin !== undefined).map((p) => [p.start, p.end]),
    folds.map((p) => [p.start, p.end]),
  );
});

test('can step: is false when a step would leave less than the minimum run, and true at exactly the minimum', () => {
  assert.equal(canStep({ folded: true, start: 0, end: FOLD_STEP + MIN_FOLD_RUN - 1, origin: 0 }), false);
  assert.equal(canStep({ folded: true, start: 0, end: FOLD_STEP + MIN_FOLD_RUN, origin: 0 }), true);
});

test('can step: measures the length of a piece that does not start at the first unit', () => {
  assert.equal(canStep({ folded: true, start: 20, end: 20 + FOLD_STEP + MIN_FOLD_RUN - 1, origin: 0 }), false);
  assert.equal(canStep({ folded: true, start: 20, end: 20 + FOLD_STEP + MIN_FOLD_RUN, origin: 0 }), true);
});

// Columns fold with their own limits, and the first one is pinned.
const { context, minUnits, minRun, step } = COLUMN_LIMITS;

test('fold runs: columns keep the units around a change and the pinned first one, and fold the rest', () => {
  const runs = foldRuns({ count: 15, changed: [7], pinned: [0], limits: COLUMN_LIMITS });
  assert.deepEqual(shape(runs), [
    'show:0-1',
    `fold:1-${7 - context}`,
    `show:${7 - context}-${7 + context + 1}`,
    `fold:${7 + context + 1}-15`,
  ]);
});

test('fold runs: shows the units between the pinned one and a change instead of folding fewer than the minimum run', () => {
  const runs = foldRuns({ count: 15, changed: [3], pinned: [0], limits: COLUMN_LIMITS });
  assert.deepEqual(shape(runs), [`show:0-${3 + context + 1}`, `fold:${3 + context + 1}-15`]);
});

test('fold runs: keeps a pinned unit shown when the change is at the far end', () => {
  const runs = foldRuns({ count: 15, changed: [14], pinned: [0], limits: COLUMN_LIMITS });
  assert.deepEqual(shape(runs), ['show:0-1', `fold:1-${14 - context}`, `show:${14 - context}-15`]);
});

test('fold runs: a block of columns shorter than the column minimum is shown whole, and one of the minimum is folded', () => {
  assert.deepEqual(shape(foldRuns({ count: minUnits - 1, changed: [4], pinned: [0], limits: COLUMN_LIMITS })), [
    `show:0-${minUnits - 1}`,
  ]);
  assert.ok(
    foldRuns({ count: minUnits, changed: [minUnits - 1], pinned: [0], limits: COLUMN_LIMITS }).some((r) => r.folded),
  );
});

test('fold runs: the limits of the rows stay the defaults', () => {
  assert.deepEqual(
    shape(foldRuns({ count: 24, changed: [11] })),
    shape(foldRuns({ count: 24, changed: [11], pinned: [] })),
  );
});

test('reveal run: opens the rest too when fewer than the given minimum run would stay folded', () => {
  const run: Run = { folded: true, start: 1, end: 1 + step + minRun - 1 };
  assert.deepEqual(shape(revealRun(run, { edge: 'end', step, minRun })), [`show:1-${run.end}`]);
});

test('can step: the step of the columns is judged by the column limits', () => {
  const piece = { folded: true, start: 1, end: 1 + step + minRun, origin: 0 };
  assert.equal(canStep(piece, COLUMN_LIMITS), true);
  assert.equal(canStep({ ...piece, end: piece.end - 1 }, COLUMN_LIMITS), false);
});
