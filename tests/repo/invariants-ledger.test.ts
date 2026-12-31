// docs/invariants.md lists every property test by the name after `invariant: `, and the two must agree.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { test } from 'vitest';

import { idOf, ledgerCoverage, parseLedger, type Row, type TestsByFile } from '../../tools/testing/ledger-coverage.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const TESTS = join(ROOT, 'tests');
const LEDGER = join(ROOT, 'docs', 'invariants.md');

// A blank line ends a Markdown table, so a row after one renders as plain text.
const strayRows = (markdown: string): readonly string[] => {
  const lines = markdown.split('\n');
  return lines.filter((line, i) => /^\| [a-z0-9-]+ \|/.test(line) && lines[i - 1]?.startsWith('|') !== true);
};

const duplicates = (items: readonly string[]) => items.filter((x, i) => items.indexOf(x) !== i);

// Every way the ledger and the test names can disagree, as lines to read.
const ledgerProblems = (rows: readonly Row[], tests: TestsByFile): readonly string[] => {
  const listed = (file: string) => new Set(rows.filter((r) => r.file === file).map((r) => r.id));
  return [
    ...duplicates(rows.map((r) => r.id)).map((id) => `duplicate row: ${id}`),
    ...rows
      .filter((r) => !(tests.get(r.file) ?? []).some((title) => idOf(title) === r.id))
      .map((r) => `no test named invariant: ${r.id} in ${r.file}`),
    ...[...tests].flatMap(([file, titles]) => [
      ...titles
        .filter((title) => idOf(title) === undefined)
        .map((title) => `${file}: the name does not start with "invariant: <id>: ": ${title}`),
      ...titles
        .flatMap((title) => idOf(title) ?? [])
        .filter((id) => !listed(file).has(id))
        .map((id) => `${file}: invariant ${id} is not in the ledger`),
      ...duplicates(titles.flatMap((title) => idOf(title) ?? [])).map((id) => `${file}: duplicate invariant ${id}`),
    ]),
  ];
};

const testFiles = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? testFiles(join(dir, e.name)) : e.name.endsWith('-properties.test.ts') ? [join(dir, e.name)] : [],
  );

// The first argument of each `test('...')` call, which is how Vitest names it.
const testTitles = (path: string): readonly string[] => {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const titles: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'test') {
      const [title] = node.arguments;
      if (title !== undefined && ts.isStringLiteralLike(title)) titles.push(title.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return titles;
};

const actualTests = (): TestsByFile =>
  new Map(testFiles(TESTS).map((f) => [relative(TESTS, f).split('\\').join('/'), testTitles(f)]));

test('ledger: every property test is listed, and every row names a test that exists', () => {
  assert.deepEqual(ledgerProblems(parseLedger(readFileSync(LEDGER, 'utf8')), actualTests()), []);
});

test('ledger: every row is inside a table', () => {
  assert.deepEqual(strayRows(readFileSync(LEDGER, 'utf8')), []);
});

test('ledger: a renamed, removed, unnamed or unlisted test is reported', () => {
  const rows: readonly Row[] = [
    { id: 'a-b', file: 'core/x-properties.test.ts' },
    { id: 'c', file: 'core/x-properties.test.ts' },
  ];
  const tests = (titles: readonly string[]): TestsByFile => new Map([['core/x-properties.test.ts', titles]]);
  const ok = tests(['invariant: a-b: first', 'invariant: c: second']);
  assert.deepEqual(ledgerProblems(rows, ok), []);
  assert.deepEqual(ledgerProblems(rows, tests(['invariant: a-b: first', 'invariant: c2: second'])), [
    'no test named invariant: c in core/x-properties.test.ts',
    'core/x-properties.test.ts: invariant c2 is not in the ledger',
  ]);
  assert.deepEqual(ledgerProblems(rows, tests(['invariant: a-b: first'])), [
    'no test named invariant: c in core/x-properties.test.ts',
  ]);
  assert.deepEqual(ledgerProblems(rows, tests([...ok.get('core/x-properties.test.ts')!, 'plain name'])), [
    'core/x-properties.test.ts: the name does not start with "invariant: <id>: ": plain name',
  ]);
  assert.deepEqual(ledgerProblems([...rows, rows[0]!], ok), ['duplicate row: a-b']);
  assert.deepEqual(ledgerProblems(rows, tests([...ok.get('core/x-properties.test.ts')!, 'invariant: c: again'])), [
    'core/x-properties.test.ts: duplicate invariant c',
  ]);
});

const coverageRows: readonly Row[] = [
  { id: 'a-b', file: 'core/x-properties.test.ts' },
  { id: 'c', file: 'core/x-properties.test.ts' },
];

test('ledger: tests without an invariant are listed as orphans', () => {
  const tests: TestsByFile = new Map([
    ['core/x-properties.test.ts', ['invariant: a-b: first', 'invariant: c: second', 'invariant: z: not in the ledger']],
    ['core/plain.test.ts', ['plain one', 'plain two']],
    // The same id in another file is not the ledger row, which names core/x-properties.test.ts
    ['core/other-properties.test.ts', ['invariant: a-b: elsewhere']],
  ]);
  assert.deepEqual(ledgerCoverage(coverageRows, tests).orphans, [
    { file: 'core/x-properties.test.ts', title: 'invariant: z: not in the ledger' },
    { file: 'core/plain.test.ts', title: 'plain one' },
    { file: 'core/plain.test.ts', title: 'plain two' },
    { file: 'core/other-properties.test.ts', title: 'invariant: a-b: elsewhere' },
  ]);
});

test('ledger: invariants without a test are listed as unverified', () => {
  const tests: TestsByFile = new Map([
    ['core/x-properties.test.ts', ['invariant: a-b: first', 'invariant: c2: renamed']],
  ]);
  assert.deepEqual(ledgerCoverage(coverageRows, tests).unverified, [{ id: 'c', file: 'core/x-properties.test.ts' }]);
  assert.deepEqual(ledgerCoverage(coverageRows, new Map()).unverified, coverageRows);
});

test('ledger: nothing is orphaned or unverified when the ledger and the names agree', () => {
  const tests: TestsByFile = new Map([
    ['core/x-properties.test.ts', ['invariant: a-b: first', 'invariant: c: second']],
  ]);
  assert.deepEqual(ledgerCoverage(coverageRows, tests), { orphans: [], unverified: [] });
});
