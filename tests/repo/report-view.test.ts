import { Window } from 'happy-dom';
// The verification report: three figures drawn from the kill matrix, the cost report and the invariant ledger.
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { renderReport, type ViewSource } from '../../tools/testing/report-view.ts';

const A = 'tests/core/a.test.ts#invariant: a-one: first';
const B = 'tests/core/a.test.ts#second';
const C = 'tests/core/b.test.ts#third';
const D = 'tests/panel/p.test.ts#fourth';

const mutant = (id: string, status: string, killedBy: readonly string[] = []) => ({ id, status, killedBy });

const source = (overrides: Partial<ViewSource> = {}): ViewSource => ({
  report: {
    files: {
      'src/core/x.ts': {
        mutants: [
          mutant('m1', 'Killed', [A, B]),
          mutant('m2', 'Killed', [A]),
          mutant('m3', 'Killed', [C, D]),
          mutant('m4', 'Killed', [D]),
          mutant('m5', 'Survived'),
        ],
      },
    },
    killMatrix: { observations: [A, B, C, D].map((id) => ({ test: id, incomplete: 0 })) },
  },
  costFiles: [
    { file: '/work/tests/core/a.test.ts', tests: 2, durationMs: 100 },
    { file: '/work/tests/core/b.test.ts', tests: 1, durationMs: 30 },
    { file: '/work/tests/panel/p.test.ts', tests: 1, durationMs: 10 },
  ],
  ledger: [{ id: 'a-one', file: 'core/a.test.ts' }],
  sources: {
    matrix: { commit: '75d0838', modifiedAt: '2026-12-30T10:00:00.000Z' },
    costs: { measuredAt: '2026-12-31T08:52:08.794Z', loadBefore: 2.5, cpus: 8 },
  },
  ...overrides,
});

const count = (html: string, pattern: string): number => html.split(pattern).length - 1;

test('report view: missing data is shown as missing, not zero', () => {
  const noCosts = renderReport(source({ costFiles: undefined }));
  assert.equal(count(noCosts, 'data-missing="costs"'), 1);
  assert.equal(count(noCosts, 'data-cost="missing"'), 4);
  assert.equal(count(noCosts, 'data-cost="0'), 0);

  const noLedger = renderReport(source({ ledger: undefined }));
  assert.equal(count(noLedger, 'data-missing="ledger"'), 1);
  assert.equal(count(noLedger, 'data-tier="protected"'), 0);

  const noMatrix = renderReport(source({ report: undefined }));
  assert.equal(count(noMatrix, 'data-missing="kill-matrix"'), 3);
  assert.equal(count(noMatrix, '<circle'), 0);
});

test('report view: a test with no cost entry is missing while the others keep their cost', () => {
  const html = renderReport(source({ costFiles: [{ file: '/work/tests/core/b.test.ts', tests: 1, durationMs: 30 }] }));
  assert.equal(count(html, 'data-cost="missing"'), 3);
  assert.equal(count(html, 'data-cost="30.0"'), 1);
});

test('report view: unique kills ignore incomplete tests and shared kills', () => {
  const html = renderReport(source());
  const unique = (id: string): string | undefined =>
    new RegExp(`data-test="${id}" data-cost="[^"]+" data-tier="[^"]+" data-unique="(\\d+)"`).exec(html)?.[1];
  assert.equal(unique(A.replaceAll('"', '&quot;')), '1');
  assert.equal(unique(B.replaceAll('"', '&quot;')), '0');
  assert.equal(unique(D.replaceAll('"', '&quot;')), '1');

  const withIncomplete = source();
  const report = withIncomplete.report;
  assert.ok(report !== undefined);
  const html2 = renderReport({
    ...withIncomplete,
    report: {
      ...report,
      killMatrix: { observations: [A, B, C, D].map((t) => ({ test: t, incomplete: t === A ? 1 : 0 })) },
    },
  });
  assert.equal(count(html2, 'data-incomplete="1"'), 1);
  // m1 is now killed by B alone, and m2 by nobody
  assert.equal(
    new RegExp(`data-test="${B}" data-cost="[^"]+" data-tier="[^"]+" data-unique="(\\d+)"`).exec(html2)?.[1],
    '1',
  );
  assert.equal(count(html2, `data-test="${A}"`), 0);
});

test('report view: the matrix marks an invariant whose test is not in the kill matrix', () => {
  const html = renderReport(
    source({
      ledger: [
        { id: 'a-one', file: 'core/a.test.ts' },
        { id: 'gone', file: 'dom/z.test.ts' },
      ],
    }),
  );
  assert.equal(count(html, 'data-invariant="gone" data-missing="test"'), 1);
  assert.equal(count(html, 'data-invariant="a-one" data-layer="core" data-count="2"'), 1);
  assert.equal(count(html, 'data-invariant="a-one" data-layer="panel" data-count="0"'), 1);
});

test('report view: output is deterministic', () => {
  const given = source();
  assert.equal(renderReport(given), renderReport(given));

  const report = given.report;
  const costFiles = given.costFiles;
  assert.ok(report !== undefined && costFiles !== undefined);
  const [file] = Object.values(report.files);
  assert.ok(file !== undefined);
  const shuffled = renderReport({
    report: {
      files: {
        'src/core/x.ts': {
          mutants: [...file.mutants].reverse().map((m) => ({ ...m, killedBy: [...m.killedBy].reverse() })),
        },
      },
      killMatrix: { observations: [...report.killMatrix.observations].reverse() },
    },
    costFiles: [...costFiles].reverse(),
    sources: given.sources,
    ledger: given.ledger,
  });
  assert.equal(shuffled, renderReport(given));
});

const JAPANESE = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u;

const open = (html: string) => {
  const window = new Window({ settings: { enableJavaScriptEvaluation: true } });
  window.document.write(html);
  return { document: window.document, window };
};

type Page = ReturnType<typeof open>;

const translated = ({ document }: Page) => [...document.querySelectorAll('[data-ja]:not(#language)')];
const press = ({ document, window }: Page, id = 'language'): void => {
  const button = document.getElementById(id);
  assert.ok(button instanceof window.HTMLElement);
  button.click();
};

test('report view: the language button switches the translated texts and back', () => {
  const page = open(renderReport(source()));
  const { document } = page;
  const english = translated(page).map((node) => node.textContent);
  assert.ok(english.includes('Verification report'));
  assert.equal(document.documentElement.getAttribute('lang'), 'en');
  assert.ok(english.every((text) => !JAPANESE.test(text ?? '')));
  assert.match(document.getElementById('language')?.textContent ?? '', JAPANESE);

  press(page);
  assert.equal(document.documentElement.getAttribute('lang'), 'ja');
  assert.ok(translated(page).every((node) => JAPANESE.test(node.textContent ?? '')));
  assert.equal(document.getElementById('language')?.textContent, 'English');

  press(page);
  assert.equal(document.documentElement.getAttribute('lang'), 'en');
  assert.deepEqual(
    translated(page).map((node) => node.textContent),
    english,
  );
});

test('report view: the language button also switches the labels of the figures', () => {
  const page = open(renderReport(source()));
  const { document } = page;
  const labels = (): readonly (string | null)[] =>
    [...document.querySelectorAll('svg[aria-label]')].map((node) => node.getAttribute('aria-label'));
  const english = labels();
  assert.equal(english.length, 3);
  press(page);
  assert.ok(labels().every((label) => JAPANESE.test(label ?? '')));
  press(page);
  assert.deepEqual(labels(), english);
});

test('report view: a notice about missing data is translated and keeps its marker', () => {
  const page = open(renderReport(source({ report: undefined })));
  const { document } = page;
  const notices = () => [...document.querySelectorAll('[data-missing="kill-matrix"]')];
  assert.equal(notices().length, 3);
  press(page);
  assert.equal(notices().length, 3);
  assert.ok(notices().every((node) => JAPANESE.test(node.textContent ?? '')));
});

const NEUTRAL_COLORS = ['#fff', '#111827', '#4b5563', '#888', '#b91c1c', '#d1d5db', '#e5e7eb'];

const names = (css: string): readonly string[] => [...css.matchAll(/(--[a-z-]+):/g)].map((m) => m[1] ?? '').sort();
const block = (style: string, selector: string): string => {
  const start = style.indexOf(`${selector}{`);
  return start < 0 ? '' : style.slice(start + selector.length + 1, style.indexOf('}', start));
};

test('report view: every themed color is a variable that both dark rules override', () => {
  const style = /<style>(.*?)<\/style>/s.exec(renderReport(source()))?.[1] ?? '';
  const light = block(style, ':root');
  const byOs = block(style, ':root:not([data-theme=light])');
  const forced = block(style, ':root[data-theme=dark]');
  assert.ok(names(light).length > 5);
  assert.deepEqual(names(byOs), names(light));
  assert.equal(byOs, forced);
  assert.match(style, /@media \(prefers-color-scheme: dark\)/);
  assert.match(style, /color-scheme:\s*light dark/);
});

test('report view: the figures use no fixed neutral color that would break in the dark scheme', () => {
  const html = renderReport(source());
  const markup = html.slice(html.indexOf('</style>'));
  for (const color of NEUTRAL_COLORS) assert.equal(count(markup, color), 0, color);
});

test('report view: the theme button forces the dark scheme and back', () => {
  const page = open(renderReport(source()));
  const { document } = page;
  const root = document.documentElement;
  const button = (): string => document.getElementById('theme')?.textContent ?? '';
  assert.equal(root.getAttribute('data-theme'), null);
  const initial = button();

  press(page, 'theme');
  assert.equal(root.getAttribute('data-theme'), 'dark');
  assert.notEqual(button(), initial);

  press(page, 'theme');
  assert.equal(root.getAttribute('data-theme'), 'light');
  assert.equal(button(), initial);
});

test('report view: the label of the theme button follows the language', () => {
  const page = open(renderReport(source()));
  const label = (): string => page.document.getElementById('theme')?.getAttribute('aria-label') ?? '';
  assert.doesNotMatch(label(), JAPANESE);
  press(page);
  assert.match(label(), JAPANESE);
});

const stat = (html: string, id: string): string | undefined =>
  new RegExp(`data-stat="${id}" data-value="([^"]*)"`).exec(html)?.[1];
const rows = (html: string, kind: string, attribute: string): readonly (string | undefined)[] =>
  [...html.matchAll(new RegExp(`data-look="${kind}"[^>]*? ${attribute}="([^"]*)"`, 'g'))].map((m) => m[1]);

test('report view: the summary counts come from the data', () => {
  const html = renderReport(
    source({
      ledger: [
        { id: 'a-one', file: 'core/a.test.ts' },
        { id: 'gone', file: 'dom/z.test.ts' },
      ],
    }),
  );
  assert.equal(stat(html, 'tests'), '4');
  assert.equal(stat(html, 'incomplete'), '0');
  // m5 survives, so nothing detects it
  assert.equal(stat(html, 'uncovered'), '1');
  assert.equal(stat(html, 'tiers'), '1/1/2');
  assert.equal(stat(html, 'gaps'), '1');
});

test('report view: a summary count that cannot be known is shown as missing, not zero', () => {
  const noCosts = renderReport(source({ costFiles: undefined }));
  assert.equal(count(noCosts, 'data-stat-missing="tiers"'), 1);
  assert.equal(stat(noCosts, 'tiers'), undefined);
  assert.equal(stat(noCosts, 'tests'), '4');

  const noLedger = renderReport(source({ ledger: undefined }));
  assert.equal(count(noLedger, 'data-stat-missing="gaps"'), 1);
  assert.equal(count(noLedger, 'data-stat-missing="tiers"'), 1);

  const noMatrix = renderReport(source({ report: undefined }));
  for (const id of ['tests', 'incomplete', 'uncovered', 'tiers', 'gaps']) {
    assert.equal(count(noMatrix, `data-stat-missing="${id}"`), 1, id);
    assert.equal(stat(noMatrix, id), undefined, id);
  }
});

test('report view: the scatter table lists the slowest files that have tests without unique kills', () => {
  const html = renderReport(source());
  // a.test.ts takes 100 ms (B has no unique kill), b.test.ts 30 ms (C). p.test.ts has none: D kills m4 alone.
  assert.deepEqual(rows(html, 'scatter', 'data-file'), ['tests/core/a.test.ts', 'tests/core/b.test.ts']);
  assert.deepEqual(rows(html, 'scatter', 'data-ms'), ['100.0', '30.0']);
  assert.deepEqual(rows(html, 'scatter', 'data-tests'), ['2', '1']);
  assert.deepEqual(rows(html, 'scatter', 'data-no-unique'), ['1', '1']);
  assert.deepEqual(
    [...html.matchAll(/data-listed-test="([^"]*)"/g)].map((m) => m[1]),
    [B, C],
  );
});

test('report view: a file without a cost entry is left out of the scatter table, not shown as free', () => {
  const html = renderReport(source({ costFiles: [{ file: '/work/tests/core/b.test.ts', tests: 1, durationMs: 30 }] }));
  assert.deepEqual(rows(html, 'scatter', 'data-file'), ['tests/core/b.test.ts']);
  assert.equal(count(renderReport(source({ costFiles: undefined })), 'data-look="scatter"'), 0);
});

test('report view: the matrix table lists invariants without evidence', () => {
  const E = 'tests/core/e.test.ts#invariant: e-one: nothing';
  const base = source();
  const report = base.report;
  assert.ok(report !== undefined);
  const html = renderReport({
    ...base,
    report: {
      ...report,
      killMatrix: { observations: [...report.killMatrix.observations, { test: E, incomplete: 0 }] },
    },
    ledger: [
      { id: 'gone', file: 'dom/z.test.ts' },
      { id: 'e-one', file: 'core/e.test.ts' },
      { id: 'a-one', file: 'core/a.test.ts' },
    ],
  });
  assert.deepEqual(rows(html, 'matrix', 'data-invariant'), ['e-one', 'gone']);
  assert.deepEqual(rows(html, 'matrix', 'data-state'), ['no-kills', 'no-test']);
});

test('report view: the heatmap table lists the most alike pairs of test files', () => {
  const html = renderReport(source());
  // b.test.ts kills {m3}, p.test.ts kills {m3, m4}; a.test.ts shares nothing with them
  assert.deepEqual(rows(html, 'heatmap', 'data-a'), ['tests/core/b.test.ts']);
  assert.deepEqual(rows(html, 'heatmap', 'data-b'), ['tests/panel/p.test.ts']);
  assert.deepEqual(rows(html, 'heatmap', 'data-sim'), ['0.50']);
});

test('report view: the matrix shows the gaps first and a button shows every row', () => {
  const page = open(renderReport(source()));
  const { document } = page;
  const hidden = (id: string): boolean => document.getElementById(id)?.hasAttribute('hidden') === true;
  const pressed = (id: string): string | null => document.getElementById(id)?.getAttribute('aria-pressed') ?? null;
  assert.equal(hidden('matrix-gaps'), false);
  assert.equal(hidden('matrix-all'), true);
  assert.equal(pressed('view-gaps'), 'true');

  press(page, 'view-all');
  assert.equal(hidden('matrix-gaps'), true);
  assert.equal(hidden('matrix-all'), false);
  assert.equal(pressed('view-all'), 'true');

  press(page, 'view-gaps');
  assert.equal(hidden('matrix-all'), true);
});

test('report view: every navigation link points at a section, even when data is missing', () => {
  for (const given of [source(), source({ report: undefined })]) {
    const { document } = open(renderReport(given));
    const targets = [...document.querySelectorAll('nav a')].map((link) => link.getAttribute('href') ?? '');
    assert.ok(targets.length >= 4);
    assert.ok(targets.every((href) => href.startsWith('#') && document.getElementById(href.slice(1)) !== null));
  }
});

test('report view: a mutant only incomplete tests detect counts as one no test detects', () => {
  const base = source();
  const report = base.report;
  assert.ok(report !== undefined);
  const html = renderReport({
    ...base,
    report: {
      ...report,
      killMatrix: { observations: [A, B, C, D].map((t) => ({ test: t, incomplete: t === A ? 1 : 0 })) },
    },
  });
  // m2 is killed by A alone, and A is incomplete; m5 survives
  assert.equal(stat(html, 'uncovered'), '2');
  assert.equal(stat(html, 'incomplete'), '1');
  assert.equal(stat(html, 'tests'), '3');
});

test('report view: the heatmap lists every layer with the number of files it draws', () => {
  const html = renderReport(source());
  // a.test.ts and b.test.ts are in core, p.test.ts is in panel
  const blocks = [...html.matchAll(/data-block="([^"]*)" data-files="(\d+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(blocks, [
    ['core', '2'],
    ['panel', '1'],
  ]);
});

const sourcesLine = (html: string): string => /<p class="sources[^"]*"[^>]*>(.*?)<\/p>/s.exec(html)?.[1] ?? '';
const plain = (html: string): string => html.replace(/<[^>]*>/g, '');

test('report view: the sources line names the matrix commit and date and when the costs were measured', () => {
  const line = plain(sourcesLine(renderReport(source())));
  assert.ok(line.includes('commit 75d0838'));
  assert.ok(line.includes('2026-12-30T10:00:00.000Z'));
  assert.ok(line.includes('2026-12-31T08:52:08.794Z'));
  assert.ok(line.includes('load 2.5 on 8 CPUs'));
});

test('report view: a part of the sources that is not known is shown as ?, not made up', () => {
  const line = plain(
    sourcesLine(
      renderReport(
        source({
          sources: {
            matrix: { commit: undefined, modifiedAt: '2026-12-30T10:00:00.000Z' },
            costs: { measuredAt: '2026-12-31T08:52:08.794Z', loadBefore: undefined, cpus: undefined },
          },
        }),
      ),
    ),
  );
  assert.ok(line.includes('commit ?'));
  assert.ok(line.includes('load ? on ? CPUs'));
});

test('report view: a source that was not found is named as not found', () => {
  const line = plain(sourcesLine(renderReport(source({ sources: { matrix: undefined, costs: undefined } }))));
  assert.ok(line.includes('Kill matrix: not found'));
  assert.ok(line.includes('Cost report: not found'));
});

test('report view: the costs are warned about when the machine was busy, and not otherwise', () => {
  const costs = (loadBefore: number) => ({ measuredAt: '2026-12-31T08:52:08.794Z', loadBefore, cpus: 8 });
  const busy = renderReport(source({ sources: { matrix: undefined, costs: costs(12) } }));
  assert.equal(count(busy, 'data-busy'), 1);
  assert.ok(plain(sourcesLine(busy)).includes('busy'));
  const idle = renderReport(source({ sources: { matrix: undefined, costs: costs(3) } }));
  assert.equal(count(idle, 'data-busy'), 0);
});

test('report view: the sources line is translated when the language button is pressed', () => {
  const page = open(renderReport(source({ sources: { matrix: undefined, costs: undefined } })));
  const line = page.document.querySelector('.sources');
  assert.ok(line !== null);
  const english = line.textContent;
  const button = page.document.getElementById('language');
  assert.ok(button instanceof page.window.HTMLElement);
  button.click();
  assert.ok(line.textContent !== english);
  assert.ok(line.textContent.includes('見つかりません'));
});
