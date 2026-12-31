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
