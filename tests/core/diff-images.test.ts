import assert from 'node:assert/strict';
import { test } from 'vitest';

import { imagePath, imageSources, isImageContent, versionImage } from '../../src/core/diff/images';

test('diff images: resolves a src against the folder of the document or the repository root', () => {
  const at = (src: string) => imagePath('docs/sub/a.md', src);
  assert.equal(at('p.png'), 'docs/sub/p.png');
  assert.equal(at('./img/P.JPEG?raw=1#x'), 'docs/sub/img/P.JPEG');
  assert.equal(at('../p.svg'), 'docs/p.svg');
  assert.equal(at('/assets/a%20b.gif'), 'assets/a b.gif');
  assert.equal(at('100%.webp'), 'docs/sub/100%.webp');
});

test('diff images: rejects URLs, paths leaving the repository and other files', () => {
  const rejected = [
    'https://example.com/a.png',
    'HTTP://example.com/a.png',
    '//example.com/a.png',
    'data:image/png;base64,AA==',
    'file:///etc/a.png',
    '../../../a.png',
    '%2e%2e/%2e%2e/%2e%2e/a.png',
    '..%2f..%2f..%2fa.png',
    '.GIT/a.png',
    'a\\b.png',
    'notes.md',
    'png',
    '',
  ];
  for (const src of rejected) assert.equal(imagePath('docs/sub/a.md', src), undefined, src);
});

test('diff images: finds markdown and HTML images, nested ones too', () => {
  const token = (type: string, content = '', src: string | null = null, children: never[] | null = null) => ({
    type,
    content,
    children,
    attrGet: () => src,
  });
  const inline = {
    ...token('inline'),
    children: [token('image', '', 'a.png'), token('html_inline', `<IMG alt='x > y' data-src="no.png" SRC='b.png'>`)],
  };
  const block = token('html_block', '<p><img src=c.png></p>\n<img src="d&amp;e.png" />\n<imgx src="no.png">');
  assert.deepEqual(imageSources([inline, block]), ['a.png', 'b.png', 'c.png', 'd&e.png']);
});

test('diff images: accepts content only when it is what the name says', () => {
  const bytes = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
  assert.equal(isImageContent('image/png', bytes('\x89PNG\r\n')), true);
  assert.equal(isImageContent('image/jpeg', bytes('\xff\xd8\xff\xe0')), true);
  assert.equal(isImageContent('image/gif', bytes('GIF89a')), true);
  assert.equal(isImageContent('image/webp', bytes('RIFF0000WEBPVP8 ')), true);
  assert.equal(isImageContent('image/webp', bytes('RIFF0000WAVE')), false);
  assert.equal(isImageContent('image/svg+xml', bytes('\xef\xbb\xbf\n <svg/>')), true);
  assert.equal(isImageContent('image/png', bytes('version https://git-lfs.github.com/spec/v1')), false);
});

test('diff images: takes only data: images from a payload', () => {
  const images = {
    data: { ok: 'data:image/png;base64,AA==', web: 'https://example.com/a.png', html: 'data:text/html;base64,AA==' },
    before: {},
    after: { 'a.png': 'ok', 'b.png': 'web', 'c.png': 'html' },
  };
  assert.equal(versionImage(images, 'after', 'a.png')?.url, 'data:image/png;base64,AA==');
  assert.deepEqual(versionImage(images, 'after', 'b.png'), { id: 'web', url: undefined });
  assert.deepEqual(versionImage(images, 'after', 'c.png'), { id: 'html', url: undefined });
  assert.equal(versionImage(images, 'after', 'constructor'), undefined);
  assert.equal(versionImage(images, 'before', 'a.png'), undefined);
});

test('diff images: a data: URL must be the whole value', () => {
  const images = {
    data: { a: 'https://x/data:image/png;base64,AA==', b: 'data:image/png;base64,AA==" onerror="x' },
    before: {},
    after: { 'a.png': 'a', 'b.png': 'b' },
  };
  assert.equal(versionImage(images, 'after', 'a.png')?.url, undefined);
  assert.equal(versionImage(images, 'after', 'b.png')?.url, undefined);
});

test('diff images: rejects another content under each image type', () => {
  const text = Array.from('plain text', (c) => c.charCodeAt(0));
  for (const type of ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'] as const)
    assert.equal(isImageContent(type, text), false, type);
});

test('diff images: reads the edge forms of a src', () => {
  assert.equal(imagePath('a.md', 'img/a:b.png'), 'img/a:b.png');
  assert.equal(imagePath('a.md', 'a.png?x=\n1'), 'a.png');
  const html = '<img alt="src=no.png" src="&lt;a&gt;&quot;&#39;&amp;.png">';
  const token = { type: 'html_block', content: html, children: null, attrGet: () => null };
  assert.deepEqual(imageSources([token]), [`<a>"'&.png`]);
});
