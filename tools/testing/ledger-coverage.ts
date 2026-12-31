import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

export type Row = { readonly id: string; readonly file: string };
export type TestsByFile = ReadonlyMap<string, readonly string[]>;
export type Orphan = { readonly file: string; readonly title: string };
export type Coverage = { readonly orphans: readonly Orphan[]; readonly unverified: readonly Row[] };

const PREFIX = /^invariant: ([a-z0-9-]+): /;

export const idOf = (title: string): string | undefined => PREFIX.exec(title)?.[1];

export const parseLedger = (markdown: string): readonly Row[] =>
  markdown.split('\n').flatMap((line) => {
    const m = /^\| ([a-z0-9-]+) \| (\S+\.test\.ts) \|$/.exec(line);
    return m ? [{ id: m[1]!, file: m[2]! }] : [];
  });

// Unlike the ledger check, this only reports. An orphan is a place to start looking, not evidence that the test can go.
export const ledgerCoverage = (rows: readonly Row[], tests: TestsByFile): Coverage => {
  const listed = (file: string, id: string) => rows.some((r) => r.file === file && r.id === id);
  const orphans = [...tests].flatMap(([file, titles]) =>
    titles.filter((title) => !listed(file, idOf(title) ?? '')).map((title) => ({ file, title })),
  );
  const unverified = rows.filter((r) => !(tests.get(r.file) ?? []).some((title) => idOf(title) === r.id));
  return { orphans, unverified };
};

const testFiles = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? testFiles(join(dir, e.name)) : e.name.endsWith('.test.ts') ? [join(dir, e.name)] : [],
  );

// The first argument of each `test(...)` or `test.xxx(...)` call. A title built at run time is kept as its source text.
const testTitles = (path: string): readonly string[] => {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const titles: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.expression : node.expression;
      const [title] = node.arguments;
      if (ts.isIdentifier(callee) && callee.text === 'test' && title !== undefined) {
        titles.push(ts.isStringLiteralLike(title) ? title.text : title.getText(source));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return titles;
};

export const allTests = (testsDir: string): TestsByFile =>
  new Map(testFiles(testsDir).map((f) => [relative(testsDir, f).split('\\').join('/'), testTitles(f)]));
