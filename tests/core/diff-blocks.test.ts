import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  diffSides,
  foldRows,
  frontmatterLength,
  isMarkdownPath,
  pairBlocks,
  pairByKey,
  type Block,
  type BlockRow,
} from '../../src/core/diff/blocks';
import { parseUnified } from '../../src/core/diff/diff';
import { MAX_HIGHLIGHT_LENGTH } from '../../src/core/diff/words';

const blocks = (...sources: string[]): Block[] =>
  sources.map((source, i) => ({ line: i + 1, kind: source.startsWith('#') ? 'heading' : 'paragraph', source }));

const lines = (body: string[]) => parseUnified(['@@ -1 +1 @@', ...body].join('\n')).rows;

const label = (r: BlockRow<Block>): string => {
  if (r.type === 'added') return `+${r.after.source}`;
  if (r.type === 'removed') return `-${r.before.source}`;
  return r.type === 'same' ? r.after.source : `${r.before.source}>${r.after.source}`;
};

test('rendered blocks: pairs a rewritten block and marks inserted and deleted ones', () => {
  const rows = pairBlocks(
    { before: blocks('a', 'b', 'c', 'd'), after: blocks('a', 'B', 'c', '# new') },
    lines([' a', '-b', '+B', ' c', '-d', '+# new']),
  );
  assert.deepEqual(rows.map(label), ['a', 'b>B', 'c', '-d', '+# new']);
});

test('rendered blocks: a block git moved within a gap but left as it was is not marked', () => {
  const rows = pairBlocks({ before: blocks('a'), after: blocks('a') }, lines(['-a', '+a']));
  assert.deepEqual(
    rows.map((r) => r.type),
    ['same'],
  );
});

const folds = (before: Block[], after: Block[], body: string[]) =>
  foldRows(pairBlocks({ before, after }, lines(body))).map((s) => ({ folded: s.folded, rows: s.rows.map(label) }));

test('rendered blocks: folds unchanged blocks except one around a change and the heading above it', () => {
  const before = ['# h', 'a', 'b', 'c', 'd', 'e', 'f'];
  const after = ['# h', 'a', 'b', 'c', 'D', 'e', 'f'];
  const body = [' # h', ' a', ' b', ' c', '-d', '+D', ' e', ' f'];
  assert.deepEqual(folds(blocks(...before), blocks(...after), body), [
    { folded: false, rows: ['# h'] },
    { folded: true, rows: ['a', 'b'] },
    { folded: false, rows: ['c', 'd>D', 'e'] },
    { folded: true, rows: ['f'] },
  ]);
});

test('rendered blocks: keeps the old heading above a change under an added or removed heading', () => {
  const shown = (before: string[], after: string[], body: string[]) =>
    folds(blocks(...before), blocks(...after), body).flatMap((s) => (s.folded ? [] : s.rows));
  const added = [' # kept', ' a', ' b', '+# new', ' c', ' d', '-e', '+E'];
  assert.ok(
    shown(['# kept', 'a', 'b', 'c', 'd', 'e'], ['# kept', 'a', 'b', '# new', 'c', 'd', 'E'], added).includes('# kept'),
  );
  const removed = [' # kept', ' a', ' b', '-# gone', ' c', ' d', '-e', '+E'];
  assert.ok(
    shown(['# kept', 'a', 'b', '# gone', 'c', 'd', 'e'], ['# kept', 'a', 'b', 'c', 'd', 'E'], removed).includes(
      '# kept',
    ),
  );
});

test('rendered blocks: the unchanged blocks of the text diff stay paired after an insertion', () => {
  const rows = pairBlocks({ before: blocks('a', 'b'), after: blocks('new', 'a', 'b') }, lines(['+new', ' a', ' b']));
  assert.deepEqual(rows.map(label), ['+new', 'a', 'b']);
});

test('rendered blocks: a block whose first line is unchanged but whose later lines differ is changed', () => {
  const block = (source: string): Block[] => [{ line: 1, kind: 'paragraph', source }];
  const rows = pairBlocks({ before: block('x\ny'), after: block('x\nz') }, lines([' x', '-y', '+z']));
  assert.deepEqual(rows.map(label), ['x\ny>x\nz']);
});

test('rendered blocks: only .md and .markdown files are markdown', () => {
  assert.deepEqual(['a.md', 'b.MARKDOWN', 'c.mdx', 'md', 'd.md.ts'].map(isMarkdownPath), [
    true,
    true,
    false,
    false,
    false,
  ]);
});

test('rendered blocks: rebuilds both versions from the diff and reports a missing side', () => {
  assert.deepEqual(diffSides(lines([' a', '-b', '+B'])), { before: 'a\nb', after: 'a\nB' });
  assert.deepEqual(diffSides(lines(['+a'])), { before: undefined, after: 'a' });
});

test('rendered blocks: measures the frontmatter only when it is at the top and closed', () => {
  assert.equal(frontmatterLength(['---\r', 'a: 1', '---\r', 'x']), 3);
  assert.equal(frontmatterLength(['x', '---', 'a', '---']), 0);
  assert.equal(frontmatterLength(['---', 'a: 1']), 0);
});

test('rendered blocks: a block whose images changed is changed, though it reads the same', () => {
  const block = (images: string): Block => ({ line: 1, kind: 'paragraph', source: '![a](a.png)', images });
  const lines = parseUnified('@@ -1 +1 @@\n ![a](a.png)').rows;
  const types = (after: string) =>
    pairBlocks({ before: [block('1')], after: [block(after)] }, lines).map((r) => r.type);
  assert.deepEqual(types('2'), ['changed']);
  assert.deepEqual(types('1'), ['same']);
});

const keyed = (key: string, source: string): Block => ({ line: 1, kind: 'paragraph', source, key });

test('rendered blocks: blocks with the same key are unchanged however their source reads', () => {
  const rows = pairBlocks({ before: [keyed('k', '**a**')], after: [keyed('k', '__a__')] }, lines(['-**a**', '+__a__']));
  assert.deepEqual(
    rows.map((r) => r.type),
    ['same'],
  );
});

test('rendered blocks: blocks with different keys are changed even when their source reads the same', () => {
  const rows = pairBlocks({ before: [keyed('k', 'a')], after: [keyed('l', 'a')] }, lines(['-a', '+a']));
  assert.deepEqual(
    rows.map((r) => r.type),
    ['changed'],
  );
});

const paragraphs = (...sources: string[]): Block[] =>
  sources.map((source, i) => ({ line: i + 1, kind: 'paragraph', source }));

test('blocks: pairs an edited block with its own version, not with the first one of its kind', () => {
  const p1 = 'The quick brown fox jumps over the lazy dog.';
  const p2 = 'Pack my box with five dozen liquor jugs.';
  const rows = pairBlocks(
    { before: paragraphs(p1, p2), after: paragraphs('Pack my box with six dozen liquor jugs.') },
    [],
  );
  assert.deepEqual(rows.map(label), [`-${p1}`, `${p2}>Pack my box with six dozen liquor jugs.`]);
});

test('blocks: does not pair blocks that share nothing', () => {
  const rows = pairBlocks({ before: paragraphs('alpha beta gamma'), after: paragraphs('zzz qqq www') }, []);
  assert.deepEqual(rows.map(label), ['-alpha beta gamma', '+zzz qqq www']);
});

test('blocks: pairs edited Japanese paragraphs', () => {
  const unrelated = 'この文書の目的は、設定の手順を説明することです。';
  const old = '今日は天気がよいので、公園まで散歩に行きました。';
  const edited = '今日は天気がよかったので、公園まで散歩に行きました。';
  const rows = pairBlocks({ before: paragraphs(unrelated, old), after: paragraphs(edited) }, []);
  assert.deepEqual(rows.map(label), [`-${unrelated}`, `${old}>${edited}`]);
});

test('blocks: a gap too long to compare still keeps every block once and in order', () => {
  const side = (prefix: string): Block[] => paragraphs(...Array.from({ length: 300 }, (_, i) => `${prefix} ${i}`));
  const before = side('old');
  const after = side('new');
  const rows = pairBlocks({ before, after }, []);
  assert.deepEqual(
    rows.flatMap((r) => (r.type === 'added' ? [] : [r.before])),
    before,
  );
  assert.deepEqual(
    rows.flatMap((r) => (r.type === 'removed' ? [] : [r.after])),
    after,
  );
});

test('blocks: capitals, spacing and full-width forms do not keep an edited block from pairing', () => {
  const rows = pairBlocks({ before: paragraphs('Ｈｅｌｌｏ   World'), after: paragraphs('hello world!') }, []);
  assert.deepEqual(rows.map(label), ['Ｈｅｌｌｏ   World>hello world!']);
});

test('blocks: a block pairs with the closer of two candidates, and the other is added', () => {
  const near = 'install the plugin with the command line';
  const rows = pairBlocks(
    {
      before: paragraphs(near),
      after: paragraphs('a loosely related note about the plugin', 'install the plugin with a command line'),
    },
    [],
  );
  assert.deepEqual(rows.map(label), [
    '+a loosely related note about the plugin',
    `${near}>install the plugin with a command line`,
  ]);
});

test('blocks: pairing by key keeps an edited block with its own version when another is inserted before it', () => {
  const rows = pairByKey({
    before: blocks('first item', 'the quick brown fox', 'last item'),
    after: blocks('first item', 'unrelated 12345', 'the quick red fox', 'last item'),
  });
  assert.deepEqual(rows?.map(label), [
    'first item',
    '+unrelated 12345',
    'the quick brown fox>the quick red fox',
    'last item',
  ]);
});

test('blocks: pairing by key refuses more blocks than can be compared', () => {
  const many = (count: number) => blocks(...Array.from({ length: count }, () => 'a'));
  assert.equal(
    pairByKey({ before: many(MAX_HIGHLIGHT_LENGTH), after: many(MAX_HIGHLIGHT_LENGTH) })?.length,
    MAX_HIGHLIGHT_LENGTH,
  );
  assert.equal(pairByKey({ before: many(MAX_HIGHLIGHT_LENGTH + 1), after: many(1) }), undefined);
});

// The likenesses of the two edits add up to more than the one unchanged block.
const ALIKE = {
  before: blocks('item one alpha', 'item one beta'),
  after: blocks('item one beta', 'item one gamma'),
};

test('blocks: pairing by key keeps an unchanged block rather than two edits that are more alike in sum', () => {
  assert.deepEqual(pairByKey(ALIKE)?.map(label), ['-item one alpha', 'item one beta', '+item one gamma']);
});

test('blocks: a line git kept anchors its block rather than two edits that are more alike in sum', () => {
  const rows = pairBlocks(ALIKE, lines(['-item one alpha', ' item one beta', '+item one gamma']));
  assert.deepEqual(rows.map(label), ['-item one alpha', 'item one beta', '+item one gamma']);
});
