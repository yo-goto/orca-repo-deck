import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { isOneSidedDiff } from '../../src/core/diff/diff';
import { renderedBlocker, renderedKind } from '../../src/core/diff/rendered';

const file = fc.constantFrom('a.png', 'a.SVG', 'a.md', 'a.ts', 'png');
const diff = fc.constantFrom('', '@@ -1 +1 @@\n-a\n+b', 'Binary files a/x and b/x differ');
const side = fc.constantFrom<'before' | 'after' | 'none'>('before', 'after', 'none');

test('invariant: rendered-only-without-lines: only a picture without diff lines cannot be switched', () => {
  fc.assert(
    fc.property(file, diff, side, (name, text, has) => {
      const images = {
        data: {},
        before: has === 'before' ? { [name]: 'i' } : {},
        after: has === 'after' ? { [name]: 'i' } : {},
      };
      const picture = has !== 'none' && /\.(png|svg)$/i.test(name);
      const lines = text.startsWith('@@');
      const expected = picture ? (lines ? 'switchable' : 'only') : lines && name === 'a.md' ? 'switchable' : 'none';
      assert.equal(renderedKind({ title: '', file: name, diff: text, images }), expected);
    }),
  );
});

const flag = fc.constantFrom(true, false, undefined);

test('invariant: rendered-blocked-without-whole-document: a cut diff or an excerpt blocks everything but pictures', () => {
  fc.assert(
    fc.property(file, flag, flag, fc.boolean(), (name, truncated, excerpt, has) => {
      const images = { data: {}, before: {}, after: has ? { [name]: 'i' } : {} };
      const payload = {
        title: '',
        file: name,
        diff: '',
        images,
        ...(truncated === undefined ? {} : { truncated }),
        ...(excerpt === undefined ? {} : { excerpt }),
      };
      const picture = has && /\.(png|svg)$/i.test(name);
      const whole = truncated !== true && excerpt !== true;
      assert.equal(renderedBlocker(payload) === undefined, picture || whole);
    }),
  );
});

const header = fc.constantFrom('new file mode 100644', 'deleted file mode 100644');
const content = fc.tuple(fc.constantFrom(' ', '+', '-'), header).map((parts) => parts.join(''));

test('invariant: one-sided-diff-from-header: only the header of git, never a line of the file, makes a diff one-sided', () => {
  fc.assert(
    fc.property(fc.array(content), header, (lines, mode) => {
      const body = ['@@ -1 +1 @@', ...lines].join('\n');
      assert.equal(isOneSidedDiff(body), false);
      assert.equal(isOneSidedDiff(`diff --git a/a b/a\n${mode}\n${body}`), true);
    }),
  );
});
