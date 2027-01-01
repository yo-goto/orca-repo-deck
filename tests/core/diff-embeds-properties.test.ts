import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { parseEmbed, resolveEmbed } from '../../src/core/diff/embeds';

const folder = fc.constantFrom('a', 'b', 'A', 'docs', 'x y');
const imageName = fc.constantFrom('p.png', 'P.PNG', 'q.jpg', 'r.svg', '100%.gif');
const imagePath = fc
  .tuple(fc.array(folder, { maxLength: 3 }), imageName)
  .map(([dirs, name]) => [...dirs, name].join('/'));
const files = fc.uniqueArray(imagePath, { maxLength: 8 });
const document = fc
  .tuple(fc.array(folder, { maxLength: 3 }), fc.constant('n.md'))
  .map(([dirs, name]) => [...dirs, name].join('/'));
const target = fc.oneof(
  imageName,
  imagePath,
  fc.constantFrom('', '..', '../p.png', '/p.png', '.git/p.png', 'p.png/', 'p', '%2e%2e/p.png', '\\p.png'),
);

test('invariant: diff-embeds-name-a-file: an embed resolves to a file of the version or to nothing', () => {
  fc.assert(
    fc.property(document, target, files, (from, t, all) => {
      const found = resolveEmbed({ from, target: t, files: all });
      assert.ok(found === undefined || all.includes(found));
    }),
  );
});

test('invariant: diff-embeds-find-own-path: the full path of a file in a folder resolves to that file', () => {
  fc.assert(
    fc.property(document, files, fc.nat(), (from, all, n) => {
      const inFolders = all.filter((file) => file.includes('/'));
      fc.pre(inFolders.length > 0);
      const file = inFolders[n % inFolders.length] ?? '';
      assert.equal(resolveEmbed({ from, target: file, files: all }), file);
    }),
  );
});

test('invariant: diff-embeds-ignore-order: the order of the files does not change the result', () => {
  fc.assert(
    fc.property(document, target, files, (from, t, all) => {
      const forward = resolveEmbed({ from, target: t, files: all });
      assert.equal(resolveEmbed({ from, target: t, files: [...all].reverse() }), forward);
    }),
  );
});

test('invariant: diff-embeds-parse-images-only: an embed that parses names an image and keeps its heading out', () => {
  const text = fc.oneof(
    fc.string(),
    fc
      .array(fc.constantFrom('a', '.png', '#', '|', '^', ' ', '3', 'x', '.pdf'), { maxLength: 8 })
      .map((p) => p.join('')),
  );
  fc.assert(
    fc.property(text, (content) => {
      const embed = parseEmbed(content);
      if (embed === undefined) return;
      assert.match(embed.target, /\.(png|jpe?g|gif|webp|svg)$/i);
      assert.equal(embed.target.includes('#') || embed.target.includes('|'), false);
      assert.notEqual(embed.alt, '');
      assert.ok(embed.width === undefined || embed.width > 0);
      assert.ok(embed.height === undefined || embed.width !== undefined);
    }),
  );
});
