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
const { foldTable } = await import('../../src/dom/fold-table');
const { listUnits, liOf, sameOwn } = await import('../../src/dom/list-units');
const { markdownBlocks } = await import('../../src/dom/markdown');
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

// A table of rows `item-<n>`, the rows in `changed` carrying a changed cell, folded as the rendered diff folds it.
const foldedTables = (count: number, changed: ReadonlySet<number>): { before: HTMLElement; after: HTMLElement } => {
  const make = (side: 'before' | 'after'): HTMLElement => {
    const el = document.createElement('table');
    const rows = Array.from({ length: count }, (_, i) => {
      const cell = changed.has(i) ? `<td class="md-cell-changed">${side} ${i}</td>` : `<td>value ${i}</td>`;
      return `<tr><td>item-${i}</td>${cell}</tr>`;
    });
    el.innerHTML = `<thead><tr><th>name</th><th>value</th></tr></thead><tbody>${rows.join('')}</tbody>`;
    return el;
  };
  const [before, after] = [make('before'), make('after')];
  foldTable(before, after);
  return { before, after };
};
const bodyRowsOf = (el: HTMLElement): HTMLElement[] => [
  ...el.querySelectorAll<HTMLElement>('tbody tr:not(.md-fold-row)'),
];
const visibleNames = (el: HTMLElement): (string | null | undefined)[] =>
  bodyRowsOf(el)
    .filter((tr) => tr.getAttribute('hidden') === null)
    .map((tr) => tr.firstElementChild?.textContent);
const pressable = (el: HTMLElement): HTMLElement[] => [
  ...el.querySelectorAll<HTMLElement>('.md-fold-row button, .md-fold-tools button'),
];

const tableCase = fc.record({
  count: fc.integer({ min: 0, max: 70 }),
  changed: fc.uniqueArray(fc.integer({ min: 0, max: 69 }), { maxLength: 6 }),
  presses: fc.array(fc.record({ side: fc.constantFrom('before', 'after'), at: fc.nat() }), { maxLength: 12 }),
});

test('invariant: fold-keeps-changes-and-sides: whatever is pressed, every changed row stays shown, both sides show the same rows, and no cell is touched', () => {
  fc.assert(
    fc.property(tableCase, ({ count, changed, presses }) => {
      const changedRows = new Set(changed.filter((i) => i < count));
      const { before, after } = foldedTables(count, changedRows);
      const cells = [before, after].map((el) => bodyRowsOf(el).map((tr) => tr.textContent));
      for (const { side, at } of presses) {
        const buttons = pressable(side === 'before' ? before : after);
        buttons[at % Math.max(buttons.length, 1)]?.click();
        for (const el of [before, after]) {
          const shown = new Set(visibleNames(el));
          for (const i of changedRows) assert.ok(shown.has(`item-${i}`));
        }
        assert.deepEqual(visibleNames(before), visibleNames(after));
      }
      assert.deepEqual(
        [before, after].map((el) => bodyRowsOf(el).map((tr) => tr.textContent)),
        cells,
      );
    }),
  );
});

test('invariant: fold-block-button-round-trip: the block button opens every row, and the next press brings back the first state', () => {
  fc.assert(
    fc.property(tableCase, ({ count, changed, presses }) => {
      const changedRows = new Set(changed.filter((i) => i < count));
      const { before, after } = foldedTables(count, changedRows);
      const first = visibleNames(after);
      const block = (el: HTMLElement, action: string): HTMLElement | null =>
        el.querySelector<HTMLElement>(`.md-fold-tools [data-action=${action}]`);
      if (block(after, 'open-block') === null) {
        assert.equal(first.length, count);
        return;
      }
      for (const { side, at } of presses) {
        const buttons = pressable(side === 'before' ? before : after).filter(
          (b) => !b.matches('.md-fold-tools button'),
        );
        buttons[at % Math.max(buttons.length, 1)]?.click();
      }
      (block(before, 'open-block') ?? block(before, 'fold-block'))?.click();
      if (block(after, 'fold-block') === null) block(after, 'open-block')?.click();
      assert.equal(visibleNames(after).length, count);
      assert.equal(visibleNames(before).length, count);
      block(after, 'fold-block')?.click();
      assert.deepEqual(visibleNames(after), first);
      assert.deepEqual(visibleNames(before), first);
    }),
  );
});

// A wide table of columns `col-<n>`, the ones in `changed` carrying a changed cell in the first row.
const foldedWideTables = (width: number, rows: number, changed: ReadonlySet<number>): HTMLElement[] => {
  const make = (side: 'before' | 'after'): HTMLElement => {
    const el = document.createElement('table');
    const head = Array.from({ length: width }, (_, c) => `<th>col-${c}</th>`).join('');
    const body = Array.from({ length: rows }, (_, r) => {
      const cells = Array.from({ length: width }, (_, c) =>
        r === 0 && changed.has(c) ? `<td class="md-cell-changed">${side} ${c}</td>` : `<td>r${r}c${c}</td>`,
      ).join('');
      return `<tr><td>item-${r}</td>${cells}</tr>`;
    }).join('');
    el.innerHTML = `<thead><tr><th>name</th>${head}</tr></thead><tbody>${body}</tbody>`;
    const block = document.createElement('div');
    block.append(el);
    return block;
  };
  const tables = [make('before'), make('after')];
  foldTable(tables[0]!, tables[1]!);
  return tables;
};
const shownColumns = (el: HTMLElement): (string | null | undefined)[] =>
  [...el.querySelectorAll<HTMLElement>('thead th:not(.md-fold-col)')]
    .filter((th) => th.getAttribute('hidden') === null)
    .map((th) => th.textContent);
// What the table says, apart from the bars and bands that the folds add
const dataCells = (el: HTMLElement): (string | null)[] =>
  [...el.querySelectorAll('tbody tr:not(.md-fold-row) td:not(.md-fold-col)')].map((td) => td.textContent);
const pressableColumns = (el: HTMLElement): HTMLElement[] => [
  ...el.querySelectorAll<HTMLElement>('.md-fold-col button, .md-fold-row button, .md-fold-tools button'),
];

const wideCase = fc.record({
  width: fc.integer({ min: 1, max: 30 }),
  rows: fc.integer({ min: 1, max: 30 }),
  changed: fc.uniqueArray(fc.integer({ min: 0, max: 29 }), { maxLength: 5 }),
  presses: fc.array(fc.record({ side: fc.constantFrom(0, 1), at: fc.nat() }), { maxLength: 14 }),
});

test('invariant: fold-columns-keep-changes-and-sides: whatever is pressed, the first column and every changed column stay shown, both sides show the same columns, and no cell is touched', () => {
  fc.assert(
    fc.property(wideCase, ({ width, rows, changed, presses }) => {
      const changedColumns = new Set(changed.filter((c) => c < width));
      const tables = foldedWideTables(width, rows, changedColumns);
      const cells = tables.map(dataCells);
      const holds = (): void => {
        for (const el of tables) {
          const shown = new Set(shownColumns(el));
          assert.ok(shown.has('name'));
          for (const c of changedColumns) assert.ok(shown.has(`col-${c}`));
        }
        assert.deepEqual(shownColumns(tables[0]!), shownColumns(tables[1]!));
      };
      holds();
      for (const { side, at } of presses) {
        const buttons = pressableColumns(tables[side]!);
        buttons[at % Math.max(buttons.length, 1)]?.click();
        holds();
      }
      assert.deepEqual(tables.map(dataCells), cells);
    }),
  );
});

// The items of a list before and after an edit: each is kept, deleted or edited, and may have a new one inserted after it.
const itemEdits = fc.array(fc.tuple(fc.constantFrom('keep', 'delete', 'edit'), fc.boolean()), {
  minLength: 1,
  maxLength: 10,
});

const listOf = (items: readonly string[]): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = `<ul>${items.map((t) => `<li>${t}<strong>bold</strong><a title="t">link</a></li>`).join('')}</ul>`;
  return el;
};

const listAfterEdits = (edits: readonly (readonly [string, boolean])[]): readonly string[] =>
  edits.flatMap(([op, insert], i) => [
    ...(op === 'delete' ? [] : [op === 'edit' ? `item ${i} gamma beta` : `item ${i} alpha beta`]),
    ...(insert ? [`new ${i} text`] : []),
  ]);

test('invariant: word-highlight-list: marking a list never changes its text or structure, and never marks an unchanged item', () => {
  fc.assert(
    fc.property(itemEdits, (edits) => {
      const [before, after] = [listOf(edits.map((_, i) => `item ${i} alpha beta`)), listOf(listAfterEdits(edits))];
      const keep = [before.textContent, after.textContent];
      const tags = (el: Element) =>
        [...el.querySelectorAll('*')].filter((e) => e.localName !== 'mark').map((e) => e.localName);
      const shape = [tags(before), tags(after)];
      markChanges('bullet_list', before, after);
      assert.deepEqual([before.textContent, after.textContent], keep);
      assert.deepEqual([tags(before), tags(after)], shape);
      const kept = new Set(edits.flatMap(([op], i) => (op === 'keep' ? [`item ${i} alpha beta`] : [])));
      for (const side of [before, after])
        for (const li of side.querySelectorAll('li'))
          if ([...kept].some((text) => li.textContent.startsWith(text)))
            assert.equal(li.querySelector('mark') === null, true);
    }),
  );
});

// Items whose text, link target, checkbox and nested list are picked apart, so that any of them may be all that differs.
const markdownItem = fc
  .record({
    box: fc.constantFrom('', '[ ] ', '[x] '),
    text: fc.constantFrom('alpha beta', 'alpha gamma', '東京で会議', 'x'),
    link: fc.constantFrom('', ' [doc](a.md)', ' [doc](b.md)'),
    nested: fc.constantFrom('', '\n  - child one', '\n  - child two', '\n  - child one\n  - child two'),
  })
  .map(({ box, text: words, link, nested }) => `- ${box}${words}${link}${nested}`);

const drawnList = (items: readonly string[]): HTMLElement => {
  const el = document.createElement('div');
  for (const drawing of markdownBlocks(items.join('\n'), () => undefined)) el.append(drawing.draw());
  return el;
};

const MARKED = '.md-word, .md-li-changed';

test('invariant: list-item-marks: every changed list item carries a mark on one of its sides, and an unchanged one carries none', () => {
  const markdownItems = fc.array(markdownItem, { minLength: 1, maxLength: 7 });
  fc.assert(
    fc.property(markdownItems, markdownItems, (a, b) => {
      const [before, after] = [drawnList(a), drawnList(b)];
      const [ib, ia] = [liOf(before.querySelector('ul')!), liOf(after.querySelector('ul')!)];
      const units = listUnits(ib, ia) ?? [];
      markChanges('bullet_list', before, after);
      assert.deepEqual(listUnits(ib, ia), units);
      for (const unit of units) {
        const items = [ib[unit.before ?? -1], ia[unit.after ?? -1]].flatMap((li) => li ?? []);
        const hasMark = items.some((li) => li.matches(MARKED) || li.querySelector(MARKED) !== null);
        assert.equal(hasMark, unit.changed);
        const [x, y] = items;
        if (!x || !y || sameOwn(x, y)) continue;
        const ownMark = items.some((li) =>
          [li, ...li.querySelectorAll('.md-word')].some((el) => el.matches(MARKED) && el.closest('li') === li),
        );
        assert.ok(ownMark);
      }
    }),
  );
});
