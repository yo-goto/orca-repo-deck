import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { fitActions, type FitButton } from '../../src/core/panel/header-actions';

const RANKS = [0, 1, 2, 3, 4, 5];

const buttonsArb = fc
  .record({
    parts: fc.array(fc.record({ width: fc.integer({ min: 1, max: 60 }), attention: fc.boolean() }), { maxLength: 6 }),
    ranks: fc.shuffledSubarray(RANKS, { minLength: RANKS.length, maxLength: RANKS.length }),
  })
  .map(({ parts, ranks }): readonly FitButton<string>[] =>
    parts.map((part, i) => ({ key: `b${i}`, width: part.width, attention: part.attention, foldRank: ranks[i]! })),
  );

const layoutArb = fc.record({
  buttons: buttonsArb,
  fixed: fc.integer({ min: 0, max: 200 }),
  countSavings: fc.integer({ min: 0, max: 40 }),
  overflowWidth: fc.integer({ min: 1, max: 40 }),
});

const widthArb = fc.integer({ min: 0, max: 600 });

test('invariant: header-actions-narrower-never-shows-more: fitActions: a narrower header never unfolds a button or brings the full count back', () => {
  fc.assert(
    fc.property(layoutArb, widthArb, widthArb, (layout, a, b) => {
      const [narrow, wide] = a <= b ? [a, b] : [b, a];
      const small = fitActions({ ...layout, available: narrow });
      const large = fitActions({ ...layout, available: wide });
      assert.ok(large.folded.every((key) => small.folded.includes(key)));
      assert.ok(!large.countShort || small.countShort);
    }),
  );
});

test('invariant: header-actions-fits-or-folds-everything: fitActions: what stays fits the width, unless nothing is left to fold', () => {
  fc.assert(
    fc.property(layoutArb, widthArb, (layout, available) => {
      const result = fitActions({ ...layout, available });
      const shown = layout.buttons.filter((button) => result.visible.includes(button.key));
      const used =
        layout.fixed -
        (result.countShort ? layout.countSavings : 0) +
        (result.folded.length > 0 ? layout.overflowWidth : 0) +
        shown.reduce((sum, button) => sum + button.width, 0);
      assert.ok(used <= available || result.visible.length === 0);
      assert.equal(result.visible.length + result.folded.length, layout.buttons.length);
    }),
  );
});

test('invariant: header-actions-folds-lowest-rank-first: fitActions: a button folds only while every button of a lower rank is folded', () => {
  fc.assert(
    fc.property(layoutArb, widthArb, (layout, available) => {
      const result = fitActions({ ...layout, available });
      const rankOf = (key: string): number => layout.buttons.find((button) => button.key === key)!.foldRank;
      for (const folded of result.folded)
        for (const visible of result.visible) assert.ok(rankOf(folded) < rankOf(visible));
    }),
  );
});

test('invariant: header-actions-count-shrinks-first: fitActions: a button folds only after the count took its short form', () => {
  fc.assert(
    fc.property(layoutArb, widthArb, (layout, available) => {
      const result = fitActions({ ...layout, available });
      if (layout.countSavings > 0 && result.folded.length > 0) assert.equal(result.countShort, true);
      if (layout.countSavings === 0) assert.equal(result.countShort, false);
    }),
  );
});
