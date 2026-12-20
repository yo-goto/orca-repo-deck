import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { htmlChanges, type HtmlNode } from '../../src/core/diff/html';

const leaf: fc.Arbitrary<HtmlNode> = fc.record({
  tag: fc.constant('#text'),
  own: fc.constantFrom('a', 'b'),
  children: fc.constant([]),
});
const { element } = fc.letrec<{ element: HtmlNode }>((tie) => ({
  element: fc.record({
    tag: fc.constantFrom('p', 'div'),
    own: fc.constantFrom('', 'x'),
    children: fc.array(fc.oneof({ depthSize: 'small' }, leaf, tie('element')), { maxLength: 4 }),
  }),
}));
const body = element.map((e) => ({ ...e, tag: 'body' }));
const copy = (n: HtmlNode): HtmlNode => ({ ...n, children: n.children.map(copy) });
const key = (n: HtmlNode): string => JSON.stringify(n);

test('invariant: html-marks-exactly-differences: there is a mark if and only if the pages differ', () => {
  fc.assert(
    fc.property(body, body, (a, b) => {
      const { before, after } = htmlChanges(a, b);
      assert.equal(before.size + after.size > 0, key(a) !== key(b));
      const same = htmlChanges(a, copy(a));
      assert.equal(same.before.size + same.after.size, 0);
    }),
  );
});

/** The tree without its marked parts: what the diff claims the two versions share. */
const unmarked = (n: HtmlNode, marks: ReadonlyMap<HtmlNode, string>): readonly string[] => {
  const mark = marks.get(n);
  if (mark === 'added' || mark === 'removed') return [];
  return n.tag === '#text' ? [] : [n.tag, ...n.children.flatMap((c) => unmarked(c, marks))];
};

test('invariant: html-unmarked-elements-correspond: the elements not added or removed pair up', () => {
  fc.assert(
    fc.property(body, body, (a, b) => {
      const { before, after } = htmlChanges(a, b);
      assert.deepEqual(unmarked(a, before), unmarked(b, after));
    }),
  );
});

test('invariant: html-marks-stay-on-elements: text is never marked, and each side gets only its own marks', () => {
  fc.assert(
    fc.property(body, body, (a, b) => {
      const { before, after } = htmlChanges(a, b);
      for (const [node, change] of before) assert.equal(node.tag !== '#text' && change !== 'added', true);
      for (const [node, change] of after) assert.equal(node.tag !== '#text' && change !== 'removed', true);
    }),
  );
});

const siblings = fc.uniqueArray(fc.integer({ min: 0, max: 30 }), { maxLength: 8 });
const listed = (values: readonly number[]): HtmlNode => ({
  tag: 'body',
  own: '',
  children: values.map((v) => ({ tag: 'p', own: String(v), children: [] })),
});

test('invariant: html-insertion-is-alone: an inserted sibling is the only mark', () => {
  fc.assert(
    fc.property(siblings, fc.nat(8), (values, at) => {
      const inserted = [...values.slice(0, at), 99, ...values.slice(at)];
      const { before, after } = htmlChanges(listed(values), listed(inserted));
      assert.equal(before.size, 0);
      assert.deepEqual(
        [...after].map(([node, change]) => [node.own, change]),
        [['99', 'added']],
      );
    }),
  );
});

const values = fc.array(fc.integer({ min: 0, max: 3 }), { maxLength: 8 });
const lcs = (a: readonly number[], b: readonly number[]): number => {
  const [x, ...xs] = a;
  const [y, ...ys] = b;
  if (x === undefined || y === undefined) return 0;
  return x === y ? 1 + lcs(xs, ys) : Math.max(lcs(xs, b), lcs(a, ys));
};

test('invariant: html-keeps-the-most-siblings: as many siblings stay unmarked as the two lists can share', () => {
  fc.assert(
    fc.property(values, values, (a, b) => {
      const after = listed(b);
      const marked = htmlChanges(listed(a), after).after;
      assert.equal(after.children.filter((c) => !marked.has(c)).length, lcs(a, b));
    }),
  );
});
