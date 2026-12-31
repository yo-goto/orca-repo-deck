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
