import assert from 'node:assert/strict';
import { test } from 'vitest';

import { embedSources, embedSrc, embedTarget, parseEmbed, resolveEmbed, splitEmbeds } from '../../src/core/diff/embeds';

test('diff embeds: splits the target, the size and the alt of an embed', () => {
  assert.deepEqual(parseEmbed('logo.png'), {
    target: 'logo.png',
    alt: 'logo.png',
    width: undefined,
    height: undefined,
  });
  assert.deepEqual(parseEmbed(' a/b.PNG | 300 '), { target: 'a/b.PNG', alt: 'a/b.PNG', width: 300, height: undefined });
  assert.deepEqual(parseEmbed('p.jpg|300x200'), { target: 'p.jpg', alt: 'p.jpg', width: 300, height: 200 });
  assert.deepEqual(parseEmbed('p.jpg|a photo'), {
    target: 'p.jpg',
    alt: 'a photo',
    width: undefined,
    height: undefined,
  });
  assert.deepEqual(parseEmbed('p.jpg|a photo|40'), { target: 'p.jpg', alt: 'a photo', width: 40, height: undefined });
  assert.deepEqual(parseEmbed('p.svg#part|2'), { target: 'p.svg', alt: 'p.svg', width: 2, height: undefined });
});

test('diff embeds: a size that is not a size stays the alt', () => {
  for (const option of ['0', '0x5', '3x', 'x3', '123456', '1.5']) {
    assert.equal(parseEmbed(`p.png|${option}`)?.alt, option, option);
    assert.equal(parseEmbed(`p.png|${option}`)?.width, undefined, option);
  }
});

test('diff embeds: leaves what is not an image to the text', () => {
  for (const content of ['note', 'note#heading', 'a.pdf', 'a.md|300', '', ' ', '|300', '#x.png', 'png']) {
    assert.equal(parseEmbed(content), undefined, content);
  }
});

test('diff embeds: the src of an embed reads back to its target', () => {
  assert.equal(embedSrc('a/b.png'), '![[a/b.png]]');
  assert.equal(embedTarget(embedSrc('a/b.png')), 'a/b.png');
  for (const src of ['a.png', '![[a.png', 'a.png]]', '/a.png', '']) assert.equal(embedTarget(src), undefined, src);
});

const lookup = (from: string, target: string, files: readonly string[]) => resolveEmbed({ from, target, files });

test('diff embeds: resolves a bare name among the files of the version', () => {
  const files = ['docs/a.md', 'assets/logo.png', 'docs/img/chart.png'];
  assert.equal(lookup('docs/a.md', 'logo.png', files), 'assets/logo.png');
  assert.equal(lookup('docs/a.md', 'chart.png', files), 'docs/img/chart.png');
  assert.equal(lookup('docs/a.md', 'missing.png', files), undefined);
  assert.equal(lookup('docs/a.md', 'ogo.png', files), undefined);
  assert.equal(lookup('docs/a.md', 'logo.png', []), undefined);
});

test('diff embeds: resolves a path from the root, then from the document, then by its end', () => {
  const files = ['assets/logo.png', 'docs/assets/logo.png', 'docs/deep/assets/logo.png', 'x/docs/img/p.png'];
  assert.equal(lookup('docs/a.md', 'assets/logo.png', files), 'assets/logo.png');
  assert.equal(lookup('docs/a.md', 'deep/assets/logo.png', files), 'docs/deep/assets/logo.png');
  assert.equal(lookup('docs/a.md', 'img/p.png', files), 'x/docs/img/p.png');
  assert.equal(lookup('docs/a.md', '/assets/logo.png', files), 'assets/logo.png');
  assert.equal(lookup('docs/a.md', '../docs/deep/assets/logo.png', files), 'docs/deep/assets/logo.png');
  assert.equal(lookup('docs/a.md', '../../assets/logo.png', files), undefined);
});

test('diff embeds: picks the nearest of several files of one name and none when tied', () => {
  const files = ['a/logo.png', 'b/logo.png', 'b/c/logo.png', 'logo.png'];
  assert.equal(lookup('b/n.md', 'logo.png', files), 'b/logo.png');
  assert.equal(lookup('b/c/d/n.md', 'logo.png', files), 'b/c/logo.png');
  assert.equal(lookup('n.md', 'logo.png', files), 'logo.png');
  assert.equal(lookup('z/n.md', 'logo.png', ['a/logo.png', 'b/logo.png']), undefined);
  assert.equal(lookup('n.md', 'logo.png', ['a/logo.png', 'b/logo.png']), undefined);
  assert.equal(lookup('a/n.md', 'logo.png', ['a/x/logo.png', 'a/y/logo.png', 'z/logo.png']), undefined);
});

test('diff embeds: prefers the exact case and falls back to any case', () => {
  assert.equal(lookup('n.md', 'Logo.PNG', ['a/logo.png', 'b/Logo.PNG']), 'b/Logo.PNG');
  assert.equal(lookup('n.md', 'Logo.PNG', ['a/logo.png']), 'a/logo.png');
  assert.equal(lookup('n.md', 'Logo.PNG', ['A/Logo.png', 'b/x.png']), 'A/Logo.png');
  assert.equal(lookup('n.md', 'logo.png', ['a/LOGO.png', 'b/Logo.png']), undefined);
  assert.equal(lookup('n.md', 'logo.png', ['a/LOGO.png', 'logo.png']), 'logo.png');
});

test('diff embeds: a name with a percent sign is not read as a URL', () => {
  assert.equal(lookup('n.md', 'a%20b.png', ['a b.png', 'a%20b.png']), 'a%20b.png');
  assert.equal(lookup('n.md', 'img/100%.png', ['img/100%.png']), 'img/100%.png');
});

test('diff embeds: trims the alt and keeps the first of several', () => {
  assert.equal(parseEmbed('p.png|  a photo  |x')?.alt, 'a photo');
  assert.equal(parseEmbed('p.png| |b')?.alt, 'b');
  assert.equal(parseEmbed('p.png|  |')?.alt, 'p.png');
});

const embed = (target: string, alt = target, width?: number, height?: number) => ({
  type: 'embed',
  embed: { target, alt, width, height },
});

test('diff embeds: cuts a text at its image embeds and keeps the rest as text', () => {
  assert.deepEqual(splitEmbeds('a ![[x.png|20]] b ![[note]] ![[y.png]]'), [
    { type: 'text', text: 'a ' },
    embed('x.png', 'x.png', 20),
    { type: 'text', text: ' b ![[note]] ' },
    embed('y.png'),
  ]);
  assert.deepEqual(splitEmbeds('![[a.png]]![[b.png]]'), [embed('a.png'), embed('b.png')]);
  assert.deepEqual(splitEmbeds('plain ![ [[x.png]] ![[x.png'), [{ type: 'text', text: 'plain ![ [[x.png]] ![[x.png' }]);
  assert.deepEqual(splitEmbeds(''), []);
  assert.deepEqual(splitEmbeds('![[\n.png]]'), [{ type: 'text', text: '![[\n.png]]' }]);
});

test('diff embeds: lists the embeds of the text tokens, nested ones too, in document order', () => {
  type Token = Parameters<typeof embedSources>[0][number];
  const token = (type: string, content: string, children: readonly Token[] | null = null): Token => ({
    type,
    content,
    children,
    attrGet: () => null,
  });
  const tokens = [
    token('inline', '', [
      token('text', 'a ![[one.png]] ![[note]]'),
      token('code_inline', '![[code.png]]'),
      token('link_open', '', [token('text', '![[two.png|5]] ![[one.png]]')]),
    ]),
    token('text', '![[three.png]]'),
  ];
  assert.deepEqual(embedSources(tokens), ['![[one.png]]', '![[two.png]]', '![[one.png]]', '![[three.png]]']);
  assert.deepEqual(embedSources([]), []);
});

test('diff embeds: splits a text with several embeds and a tail', () => {
  assert.deepEqual(splitEmbeds('![[a.png]] ![[b.png]] ![[c.png]] tail'), [
    embed('a.png'),
    { type: 'text', text: ' ' },
    embed('b.png'),
    { type: 'text', text: ' ' },
    embed('c.png'),
    { type: 'text', text: ' tail' },
  ]);
});

test('diff embeds: counts the folders between two files, not the letters of their names', () => {
  const files = ['bbbb/logo.png', 'aaaa/x/y/z/logo.png'];
  assert.equal(lookup('aaaa/n.md', 'logo.png', files), 'bbbb/logo.png');
});

test('diff embeds: a percent sign in a path is not read as an escape', () => {
  assert.equal(lookup('n.md', 'img/a%20b.png', ['img/a b.png', 'img/a%20b.png']), 'img/a%20b.png');
});

test('diff embeds: a full path from the root wins over a nearer file that ends the same', () => {
  assert.equal(lookup('docs/n.md', 'img/100%.png', ['docs/img/100%.png', 'img/100%.png']), 'img/100%.png');
});

test('diff embeds: names with Japanese or spaces are embeds and resolve', () => {
  assert.equal(parseEmbed('画像/ロゴ 2.png|説明 文|200')?.alt, '説明 文');
  assert.deepEqual(splitEmbeds('前 ![[図 1.png]] 後'), [
    { type: 'text', text: '前 ' },
    embed('図 1.png'),
    { type: 'text', text: ' 後' },
  ]);
  const files = ['画像/ロゴ.png', 'my pics/my photo.png', 'docs/ノート.md'];
  assert.equal(lookup('docs/メモ.md', 'ロゴ.png', files), '画像/ロゴ.png');
  assert.equal(lookup('docs/メモ.md', '画像/ロゴ.png', files), '画像/ロゴ.png');
  assert.equal(lookup('docs/メモ.md', 'my photo.png', files), 'my pics/my photo.png');
  assert.equal(lookup('docs/メモ.md', 'my pics/my photo.png', files), 'my pics/my photo.png');
  assert.equal(lookup('docs/メモ.md', ' my photo.png ', files), undefined);
});

test('diff embeds: a name matches whichever way its accents are composed', () => {
  const composed = 'ゴミ箱/ロゴ.png'.normalize('NFC');
  const decomposed = composed.normalize('NFD');
  assert.notEqual(composed, decomposed);
  assert.equal(lookup('n.md', decomposed, [composed]), composed);
  assert.equal(lookup('n.md', 'ロゴ.png'.normalize('NFD'), [composed]), composed);
  assert.equal(lookup('n.md', composed, [decomposed]), decomposed);
});

test('diff embeds: a heading or a block reference is not part of the name', () => {
  assert.equal(parseEmbed('p.png#^abc123')?.target, 'p.png');
  assert.equal(parseEmbed('p.png#Heading one|50')?.width, 50);
  assert.equal(parseEmbed('#^abc.png'), undefined);
});
