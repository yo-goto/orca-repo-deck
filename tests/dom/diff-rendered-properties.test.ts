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

const { markChanges, markMath } = await import('../../src/dom/inline-marks');
const { markDiagrams } = await import('../../src/dom/diagram-marks');
const { renderDiagram } = await import('../../vendor/markdown.js');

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

const leaf = fc.constantFrom('x', 'y', '1', '2', '+', '=');
const formula = fc.array(leaf, { maxLength: 8 }).map((ls) => {
  const tag = (l: string): string => (/\d/.test(l) ? 'mn' : /[+=]/.test(l) ? 'mo' : 'mi');
  return `<math><mrow>${ls.map((l) => `<${tag(l)}>${l}</${tag(l)}>`).join('')}</mrow></math>`;
});

test('invariant: math-highlight: marking changed leaves never changes the text or the structure of a formula', () => {
  fc.assert(
    fc.property(fc.array(formula, { maxLength: 3 }), fc.array(formula, { maxLength: 3 }), (a, b) => {
      const [before, after] = [document.createElement('p'), document.createElement('p')];
      before.innerHTML = a.join(' and ');
      after.innerHTML = b.join(' and ');
      const [htmlBefore, htmlAfter] = [before.innerHTML, after.innerHTML];
      markMath(before, after);
      const unmarked = (el: Element): string => el.innerHTML.replace(/ class="md-leaf-changed"/g, '');
      assert.deepEqual([unmarked(before), unmarked(after)], [htmlBefore, htmlAfter]);
    }),
  );
});

const edgeSource = ([a, text, b]: readonly [string, string, string]): string =>
  `  ${a}[${a}${text}] -->${text === '' ? '' : `|${text}|`} ${b}`;

const flowchartSource = fc
  .array(
    fc.tuple(
      fc.constantFrom('A', 'B', 'C', 'D'),
      fc.constantFrom('', 'go', 'run'),
      fc.constantFrom('A', 'B', 'C', 'D'),
    ),
    {
      minLength: 1,
      maxLength: 4,
    },
  )
  .map((edges) => ['flowchart LR', ...edges.map(edgeSource)].join('\n'));

const sequenceSource = fc
  .array(
    fc.oneof(
      fc
        .tuple(fc.constantFrom('A', 'B', 'C'), fc.constantFrom('A', 'B', 'C'), fc.constantFrom('hi', 'yo'))
        .map(([a, b, t]) => `  ${a}->>${b}: ${t}`),
      fc.constantFrom('  Note over A: n', '  Note right of B: m', '  loop L\n    A->>B: in\n  end', '  actor C'),
    ),
    { minLength: 1, maxLength: 6 },
  )
  .map((lines) => ['sequenceDiagram', '  participant A', '  participant B', ...lines].join('\n'));

const erSource = fc
  .array(
    fc.oneof(
      fc
        .tuple(
          fc.constantFrom('A', 'B', 'C'),
          fc.constantFrom('||--o{', '}|..||'),
          fc.constantFrom('A', 'B', 'C'),
          fc.constantFrom('has', 'owns'),
        )
        .map(([a, card, b, role]) => `  ${a} ${card} ${b} : ${role}`),
      fc.constantFrom(
        '  A {\n    int id PK\n  }',
        '  B {\n    string name\n    int n\n  }',
        '  C {\n    text note\n  }',
      ),
    ),
    { minLength: 1, maxLength: 6 },
  )
  .map((lines) => ['erDiagram', ...lines].join('\n'));

const diagramSource = fc.oneof(flowchartSource, sequenceSource, erSource);

const drawn = (source: string): Element => {
  const el = document.createElement('div');
  el.innerHTML = renderDiagram(source).svg;
  el.querySelector('svg')?.setAttribute('data-source', source);
  return el;
};

test(
  'invariant: diagram-highlight: marking the changed parts never changes the text or the structure of a diagram',
  {
    timeout: 30000,
  },
  () => {
    fc.assert(
      fc.property(diagramSource, diagramSource, (a, b) => {
        const [before, after] = [drawn(a), drawn(b)];
        const [htmlBefore, htmlAfter] = [before.innerHTML, after.innerHTML];
        markDiagrams(before, after);
        const unmarked = (el: Element): string =>
          el.innerHTML.replace(/ class="([^"]*?) md-diagram-(?:del|add)"/g, ' class="$1"');
        assert.deepEqual([unmarked(before), unmarked(after)], [htmlBefore, htmlAfter]);
      }),
      { numRuns: 30 },
    );
  },
);
