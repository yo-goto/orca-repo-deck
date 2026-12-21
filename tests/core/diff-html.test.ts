import assert from 'node:assert/strict';
import { test } from 'vitest';

import { htmlChanges, type HtmlNode } from '../../src/core/diff/html';

const text = (own: string): HtmlNode => ({ tag: '#text', own, children: [] });
const el = (tag: string, children: readonly HtmlNode[] = [], own = ''): HtmlNode => ({ tag, own, children });
const p = (content: string): HtmlNode => el('p', [text(content)]);
const body = (...children: readonly HtmlNode[]): HtmlNode => el('body', children);

/** `tag:text change` of every mark, in the order of the page. */
const marks = (a: HtmlNode, b: HtmlNode) => {
  const found = htmlChanges(a, b);
  const listed = (node: HtmlNode, changes: ReadonlyMap<HtmlNode, string>): readonly string[] => {
    const change = changes.get(node);
    const own = change === undefined ? [] : [`${node.tag}:${node.children[0]?.own ?? ''} ${change}`];
    return [...own, ...node.children.flatMap((c) => listed(c, changes))];
  };
  return { before: listed(a, found.before), after: listed(b, found.after) };
};

test('html changes: keeps the siblings around an insertion and a removal', () => {
  assert.deepEqual(marks(body(p('a'), p('b'), p('c')), body(p('new'), p('a'), p('b'), p('c'))), {
    before: [],
    after: ['p:new added'],
  });
  assert.deepEqual(marks(body(p('a'), p('b'), p('c')), body(p('b'), p('c'), p('d'))), {
    before: ['p:a removed'],
    after: ['p:d added'],
  });
});

test('html changes: keeps the longest run of siblings when one of them moved', () => {
  assert.deepEqual(
    marks(body(p('x'), p('a'), p('b'), p('c'), p('end')), body(p('a'), p('b'), p('c'), p('x'), p('z'))),
    {
      before: ['p:x removed', 'p:end changed'],
      after: ['p:x changed', 'p:z added'],
    },
  );
});

test('html changes: marks an element whose attributes differ, and the parent of changed text', () => {
  assert.deepEqual(marks(body(el('div', [p('a')], 'x')), body(el('div', [p('a')], 'y'))), {
    before: ['div: changed'],
    after: ['div: changed'],
  });
  assert.deepEqual(marks(body(p('a')), body(p('b'))), { before: ['p:a changed'], after: ['p:b changed'] });
});

test('html changes: tells apart trees whose tags and texts only concatenate alike', () => {
  assert.equal(marks(body(el('ab', [], '')), body(el('a', [], 'b'))).after.length > 0, true);
});

const many = (n: number): readonly HtmlNode[] => Array.from({ length: n }, (_, i) => p(String(i)));

test('html changes: finds one insertion in a long list', () => {
  const list = many(1000);
  assert.deepEqual(marks(body(...list), body(...list.slice(0, 500), p('new'), ...list.slice(500))), {
    before: [],
    after: ['p:new added'],
  });
});

test('html changes: searches a moved run of up to 300 siblings, and pairs a longer one in order', () => {
  const moved = (n: number) => {
    const list = many(n);
    return marks(body(...list), body(...list.slice(1), p('0')));
  };
  assert.deepEqual(moved(300), { before: ['p:0 removed'], after: ['p:0 added'] });
  assert.equal(moved(301).after.length, 301);
});
