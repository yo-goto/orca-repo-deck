import fc from 'fast-check';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';

import { cropOf, GUTTER, overlaySvg, sameRects, spread } from '../../tools/preview/anatomy-layout';
import { page, screenTerms } from '../../tools/preview/anatomy-page';
import { EXCLUDED, FIGURES } from '../../tools/preview/anatomy-parts';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const terms = screenTerms(read('GLOSSARY.md'));

test('anatomy: every screen and marker term is annotated or excluded', () => {
  const annotated = FIGURES.flatMap((f) => f.parts.map((p) => p.term));
  assert.deepEqual(
    [...terms.keys()].filter((term) => !annotated.includes(term) && !(term in EXCLUDED)),
    [],
    'add them to tools/preview/anatomy-parts.ts',
  );
  assert.deepEqual(
    [...annotated, ...Object.keys(EXCLUDED)].filter((term) => !terms.has(term)),
    [],
    'not in GLOSSARY.md',
  );
});

test('anatomy: the meaning of a term is its first sentence under Screen and Markers', () => {
  const glossary = '**Repo**:\nA directory.\n\n## Screen\n\n**Pane**:\nA part (e.g. this). More.\n_Avoid_: area\n';
  assert.deepEqual([...screenTerms(glossary)], [['Pane', 'A part (e.g.']]);
  assert.deepEqual([...screenTerms('\n## Screen\n\n**Row**:\nOne `a.b` line. Two.\n')], [['Row', 'One `a.b` line.']]);
});

test('anatomy: the numbers of one margin move apart and stay inside the image', () => {
  assert.deepEqual(spread([100, 105, 300], 400), [100, 130, 300]);
  assert.deepEqual(spread([399, 398], 400), [387, 357]);
});

test('anatomy: placed numbers never overlap or leave the image', () => {
  fc.assert(
    fc.property(fc.array(fc.integer({ min: -50, max: 900 }), { maxLength: 12 }), (wanted) => {
      const placed = spread(wanted, 600);
      assert.equal(placed.length, wanted.length);
      const sorted = [...placed].sort((a, b) => a - b);
      assert.ok(sorted.every((y, i) => y >= 13 && y <= 587 && (i === 0 || y - (sorted[i - 1] ?? 0) >= 30)));
    }),
  );
});

test('anatomy: a part is numbered in its margin, in the order of the table', () => {
  const rect = { x: 10, y: 50, width: 100, height: 20 };
  const svg = overlaySvg(
    [
      { part: { term: 'Row', selector: '.row', side: 'right' }, rect },
      { part: { term: 'Pane', selector: '.pane', side: 'left' }, rect },
    ],
    200,
  );
  const circles = [...svg.matchAll(/<circle cx="(\d+)"/g)].map((m) => Number(m[1]));
  assert.ok((circles[0] ?? 0) > GUTTER + 380 && (circles[1] ?? GUTTER) < GUTTER);
});

test('anatomy: a cut image holds its parts with room around them, inside the panel', () => {
  const band = (y: number, height: number) => ({ x: 0, y, width: 10, height });
  assert.deepEqual(cropOf([band(300, 20), band(500, 20)], 760), { top: 244, height: 332 });
  assert.deepEqual(cropOf([band(10, 20)], 760), { top: 0, height: 200 });
  assert.deepEqual(cropOf([band(740, 20)], 760), { top: 560, height: 200 });
});

test('anatomy: a cut never loses a part and lands on whole pixels', () => {
  const rect = fc
    .tuple(fc.integer({ min: 0, max: 759 }), fc.integer({ min: 1, max: 760 }))
    .map(([y, h]) => ({ x: 0, y, width: 10, height: Math.min(h, 760 - y) }));
  fc.assert(
    fc.property(fc.array(rect, { minLength: 1, maxLength: 6 }), (rects) => {
      const { top, height } = cropOf(rects, 760);
      assert.equal(height % 2, 0);
      assert.ok(top >= 0 && top + height <= 760);
      assert.ok(rects.every((r) => r.y >= top && r.y + r.height <= top + height));
    }),
  );
});

test('anatomy: the page tables every figure with the meaning of each term, and holds no image', () => {
  const html = page({ terms, script: '' });
  for (const figure of FIGURES) {
    assert.ok(html.includes(`data-figure="${figure.name}"`), figure.name);
    for (const { term } of figure.parts)
      assert.ok(html.includes(`<strong>${term}</strong>`), `${figure.name}: ${term}`);
  }
  assert.ok(!html.includes('<img'));
});

test('anatomy: a meaning is escaped, and its code is set in code', () => {
  const html = page({ terms: new Map([['Pane', 'Holds <rows> of `a&b`.']]), script: '' });
  assert.ok(html.includes('Holds &lt;rows&gt; of <code>a&amp;b</code>.'));
});

test('anatomy: the script cannot close the page early', () => {
  const html = page({ terms, script: 'const s = "</script>";' });
  assert.equal(html.split('</script>').length, 2);
});

const partKeys = (html: string, pattern: RegExp) => [...html.matchAll(pattern)].map((m) => m[1]);

test('anatomy: each numbered shape has a table row with the same part key', () => {
  const html = page({ terms, script: '' });
  for (const figure of FIGURES) {
    const rect = { x: 10, y: 10, width: 50, height: 30 };
    const svg = overlaySvg(
      figure.parts.map((part) => ({ part, rect })),
      200,
    );
    const section = html.slice(html.indexOf(`data-figure="${figure.name}"`)).split('</section>')[0] ?? '';
    const shapes = partKeys(svg, /<g class="part" data-part="(\d+)"/g);
    const rows = partKeys(section, /<tr data-part="(\d+)"/g);
    assert.deepEqual(
      shapes,
      figure.parts.map((_, i) => String(i + 1)),
      figure.name,
    );
    assert.deepEqual(rows, shapes, figure.name);
  }
});

test('anatomy: a shape is a button named by its term, kept out of the tab order', () => {
  const part = { term: 'Row "A" & <B>', selector: '.row', side: 'right' } as const;
  const svg = overlaySvg([{ part, rect: { x: 10, y: 10, width: 50, height: 30 } }], 100);
  assert.ok(svg.includes('role="button" tabindex="-1" aria-label="Row &quot;A&quot; &amp; &lt;B&gt;"'));
});

test('anatomy: a table row is focusable and starts unpressed', () => {
  const html = page({ terms, script: '' });
  const rows = html.match(/<tr data-part="\d+"[^>]*>/g) ?? [];
  assert.ok(rows.length > 0);
  assert.ok(rows.every((row) => row.includes('tabindex="0"') && row.includes('aria-pressed="false"')));
});

test('anatomy: a part inside another is drawn after it, so that the smaller one is on top', () => {
  const big = { x: 0, y: 0, width: 300, height: 100 };
  const small = { x: 20, y: 20, width: 30, height: 30 };
  const svg = overlaySvg(
    [
      { part: { term: 'Small', selector: '.s', side: 'left' }, rect: small },
      { part: { term: 'Big', selector: '.b', side: 'right' }, rect: big },
    ],
    200,
  );
  assert.deepEqual(partKeys(svg, /<g class="part" data-part="(\d+)"/g), ['2', '1']);
});

test('anatomy: two measurements are the same only when every part is at the same place', () => {
  const a = { x: 1, y: 2, width: 3, height: 4 };
  assert.ok(sameRects([a, false], [{ ...a }, false]));
  assert.ok(!sameRects([a], [{ ...a, y: 3 }]));
  assert.ok(!sameRects([a, false], [a, { ...a }]));
  assert.ok(!sameRects([a], [a, false]));
  assert.ok(sameRects([], []));
});

test('anatomy: a figure and its table share one row container', () => {
  const html = page({ terms, script: '' });
  const sections = html.split('<section>').slice(1);
  assert.equal(sections.length, FIGURES.length);
  for (const section of sections) {
    const title = section.indexOf('<h2>');
    const pair = section.indexOf('<div class="pair">');
    const canvas = section.indexOf('<div class="canvas"');
    const table = section.indexOf('<table>');
    assert.ok(title >= 0 && title < pair, 'the title stays above the row');
    assert.ok(pair < canvas && canvas < table, 'the figure and the table are both in the row, figure first');
  }
});

test('anatomy: the table stays on screen beside a figure taller than the window, from 820px', () => {
  const html = page({ terms, script: '' });
  const wide = /@media \(min-width: 820px\) \{([^@]*)\}\n/.exec(html)?.[1] ?? '';
  assert.match(wide, /\.pair \{[^}]*display:flex[^}]*align-items:stretch/);
  assert.match(wide, /\.sticky \{[^}]*position:sticky[^}]*max-height:calc\(100vh - 16px\)[^}]*overflow:auto/);
  assert.match(wide, /body \{[^}]*max-width:1040px/);
});

test('anatomy: the page keeps a margin at its sides, narrow or wide', () => {
  const html = page({ terms, script: '' });
  assert.match(html, /body \{[^}]*padding:0 24px[^}]*box-sizing:border-box/);
});

test('anatomy: pressing a shape leaves no focus ring on it, but a table row keeps its own', () => {
  const html = page({ terms, script: '' });
  assert.match(html, /\.part:focus \{[^}]*outline:none/);
  assert.match(html, /tr\[data-part\]:focus-visible \{[^}]*outline:2px solid/);
});
