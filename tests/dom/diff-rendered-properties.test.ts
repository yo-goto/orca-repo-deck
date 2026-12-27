import fc from 'fast-check';
import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { test } from 'vitest';

const win = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of Object.getOwnPropertyNames(win)) {
  if (k in g) continue;
  try {
    g[k] = (win as unknown as Record<string, unknown>)[k];
  } catch {
    // read-only on globalThis
  }
}
g.window = win;
g.document = win.document;

const { markChanges } = await import('../../src/dom/inline-marks');

const word = fc.constantFrom('alpha', 'beta', '東京', '大阪', 'x', ' ', ', ');
const text = fc.array(word, { maxLength: 12 }).map((w) => w.join(''));

const block = (a: string, b: string): HTMLElement => {
  const el = document.createElement('p');
  el.innerHTML = `${a.replace(/</g, '&lt;')}<strong>${b}</strong><a title="t">${a}</a>`;
  return el;
};

test('invariant: word-highlight: marking changed words never changes the text or the structure of a block', () => {
  fc.assert(
    fc.property(text, text, text, text, (a1, b1, a2, b2) => {
      const [before, after] = [block(a1, b1), block(a2, b2)];
      const keep = [before.textContent, after.textContent];
      const tags = (el: Element) =>
        [...el.querySelectorAll('*')].filter((e) => e.localName !== 'mark').map((e) => e.localName);
      const shape = [tags(before), tags(after)];
      markChanges('paragraph', before, after);
      assert.deepEqual([before.textContent, after.textContent], keep);
      assert.deepEqual([tags(before), tags(after)], shape);
    }),
  );
});

const longText = fc.array(word, { minLength: 20, maxLength: 40 }).map((w) => w.join(''));

const table = (cells: readonly string[]): HTMLElement => {
  const el = document.createElement('table');
  el.innerHTML = `<tbody>${cells.map((c) => `<tr><td>${c.replace(/</g, '&lt;')}<strong>${c}</strong><a title="t">${c}</a></td></tr>`).join('')}</tbody>`;
  return el;
};

test('invariant: word-highlight-table-cells: marking changed words inside table cells never changes the text or the structure of a table', () => {
  fc.assert(
    fc.property(fc.array(longText, { maxLength: 4 }), fc.array(longText, { maxLength: 4 }), (a, b) => {
      const [before, after] = [table(a), table(b)];
      const keep = [before.textContent, after.textContent];
      const tags = (el: Element) =>
        [...el.querySelectorAll('*')].filter((e) => e.localName !== 'mark').map((e) => e.localName);
      const shape = [tags(before), tags(after)];
      markChanges('table', before, after);
      assert.deepEqual([before.textContent, after.textContent], keep);
      assert.deepEqual([tags(before), tags(after)], shape);
    }),
  );
});
