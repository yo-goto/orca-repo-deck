import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { press, type Target } from '../../tools/preview/anatomy-select';

const graph1: Target = { figure: 'graph', part: 1 };
const graph2: Target = { figure: 'graph', part: 2 };
const menu1: Target = { figure: 'menu', part: 1 };

test('anatomy: pressing a part selects it', () => {
  assert.deepEqual(press(undefined, graph1), graph1);
});

test('anatomy: pressing the selected part again clears it', () => {
  assert.equal(press(graph1, graph1), undefined);
});

test('anatomy: selecting another part replaces the selection', () => {
  assert.deepEqual(press(graph1, graph2), graph2);
});

test('anatomy: the same number in another figure is another part', () => {
  assert.deepEqual(press(graph1, menu1), menu1);
});

test('anatomy: pressing the margin clears the selection', () => {
  assert.equal(press(graph1, undefined), undefined);
  assert.equal(press(undefined, undefined), undefined);
});

const target = fc.record({ figure: fc.constantFrom('graph', 'menu'), part: fc.integer({ min: 1, max: 4 }) });

test('anatomy: whatever is pressed, at most one part stays selected, and it is one that was pressed', () => {
  fc.assert(
    fc.property(fc.array(fc.option(target, { nil: undefined })), (presses) => {
      const end = presses.reduce<Target | undefined>(press, undefined);
      assert.ok(end === undefined || presses.some((p) => p?.figure === end.figure && p.part === end.part));
    }),
  );
});

test('anatomy: pressing a part twice in a row leaves nothing selected, unless it was the selection', () => {
  fc.assert(
    fc.property(fc.option(target, { nil: undefined }), target, (start, pressed) => {
      const same = start?.figure === pressed.figure && start.part === pressed.part;
      assert.deepEqual(press(press(start, pressed), pressed), same ? pressed : undefined);
    }),
  );
});
