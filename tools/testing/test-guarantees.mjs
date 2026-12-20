import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const [input, output] = process.argv.slice(2);
if (input === undefined || output === undefined || process.argv.length !== 4) {
  throw new Error(
    'Usage: node tools/testing/test-guarantees.mjs <vitest-results.json> <report.md> (from the repo root)',
  );
}
if (resolve(input) === resolve(output)) throw new Error('Input and output must be different files');

const root = process.cwd();
const tests = join(root, 'tests');
const ledger = join(root, 'docs/invariants.md');
const rows = readFileSync(ledger, 'utf8')
  .split('\n')
  .flatMap((line) => {
    const text = line.trim();
    if (!text.startsWith('|') || /^\|\s*Invariant\s*\|/.test(text) || /^\|[-:|\s]+\|$/.test(text)) return [];
    const row = /^\|\s*([a-z0-9-]+)\s*\|\s*(\S+\.test\.ts)\s*\|$/.exec(text);
    if (row === null) throw new Error(`Invalid invariant ledger row: ${text}`);
    return [{ id: row[1], file: row[2] }];
  });
if (rows.length === 0) throw new Error('Invalid invariant ledger: no invariants');
const listed = new Map();
for (const row of rows) {
  if (listed.has(row.id)) throw new Error(`Duplicate invariant in ledger: ${row.id}`);
  listed.set(row.id, row.file);
}

const propertyFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? propertyFiles(join(dir, entry.name))
      : entry.name.endsWith('-properties.test.ts')
        ? [join(dir, entry.name)]
        : [],
  );
const declarations = new Map();
for (const path of propertyFiles(tests)) {
  const file = relative(tests, path).split(sep).join('/');
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const expression = node.expression;
      const direct = ts.isIdentifier(expression) && expression.text === 'test';
      const method =
        ts.isPropertyAccessExpression(expression) &&
        ts.isIdentifier(expression.expression) &&
        expression.expression.text === 'test';
      if (direct || method) {
        const [title] = node.arguments;
        const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
        if (
          title === undefined ||
          !ts.isStringLiteralLike(title) ||
          (method && !['skip', 'todo', 'only'].includes(expression.name.text))
        ) {
          throw new Error(`Unsupported property test registration: ${file}:${line}`);
        }
        const name = title.text;
        const match = /^invariant: ([a-z0-9-]+): (.+)$/s.exec(name);
        if (match === null || match[2].trim() === '')
          throw new Error(`Unsupported property test title: ${file}:${line}`);
        const [, id, description] = match;
        if (declarations.has(id)) throw new Error(`Duplicate invariant in tests: ${id}`);
        if (listed.get(id) !== file) throw new Error(`Invalid invariant ledger: unlisted ${id} in ${file}`);
        declarations.set(id, { name, description, path, line });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
for (const row of rows) {
  if (!declarations.has(row.id)) throw new Error(`Invalid invariant ledger: missing test for ${row.id} in ${row.file}`);
}

const run = JSON.parse(readFileSync(input, 'utf8'));
if (run === null || typeof run !== 'object' || typeof run.success !== 'boolean' || !Array.isArray(run.testResults)) {
  throw new Error('Invalid Vitest JSON: expected success and testResults');
}
const sources = new Map(rows.map((row) => [realpathSync(resolve(tests, row.file)), new Map()]));
for (const row of rows) {
  const declaration = declarations.get(row.id);
  sources.get(realpathSync(declaration.path)).set(declaration.name, row.id);
}
const statuses = new Map([
  ['passed', 'passed'],
  ['failed', 'failed'],
  ['pending', 'skipped'],
  ['skipped', 'skipped'],
  ['todo', 'skipped'],
]);
const results = new Map();
for (const file of run.testResults) {
  if (
    file === null ||
    typeof file !== 'object' ||
    typeof file.name !== 'string' ||
    !Array.isArray(file.assertionResults)
  ) {
    throw new Error('Invalid Vitest JSON: expected a file name and assertionResults');
  }
  const path = resolve(root, file.name);
  const names = existsSync(path) ? sources.get(realpathSync(path)) : undefined;
  if (names === undefined) continue;
  for (const assertion of file.assertionResults) {
    if (assertion === null || typeof assertion !== 'object' || typeof assertion.title !== 'string') {
      throw new Error('Invalid Vitest JSON: expected an assertion title');
    }
    const id = names.get(assertion.title);
    if (id === undefined) continue;
    const status = statuses.get(assertion.status);
    if (status === undefined) throw new Error(`Unsupported status: ${assertion.status}`);
    if (results.has(id)) throw new Error(`Duplicate result: ${id}`);
    results.set(id, status);
  }
}

const ENTITIES = new Map([
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
]);
const cell = (text) =>
  text
    .replace(/[&<>|`[\]*_\\]/g, (char) => ENTITIES.get(char) ?? `&#${char.codePointAt(0)};`)
    .replace(/\r?\n/g, '<br>');
const link = (path) =>
  relative(dirname(resolve(output)), resolve(path))
    .split(sep)
    .map(encodeURIComponent)
    .join('/');
const count = (status) => rows.filter((row) => (results.get(row.id) ?? 'unexecuted') === status).length;
const started = typeof run.startTime === 'number' ? new Date(run.startTime).toISOString() : 'not supplied';
const markdown = [
  '# Test guarantees',
  '',
  `Run: ${run.success ? 'passed' : 'failed'} (overall Vitest result).`,
  '',
  `Run started: ${started} (from Vitest).`,
  '',
  `Passed: ${count('passed')}; Failed: ${count('failed')}; Skipped: ${count('skipped')}; Unexecuted: ${count('unexecuted')}.`,
  '',
  `Sources: [invariants ledger](${link(ledger)}), [Vitest JSON](${link(input)}). Descriptions come from the current test titles.`,
  '',
  'Results describe the supplied run in this checkout. Missing or renamed results are unexecuted, not passes. Regenerate after code changes. A passing sampled property test is evidence for its stated check, not a proof or a measure of complete specification coverage.',
  '',
  '| Invariant | Guarantee description | Test source | Result |',
  '|---|---|---|---|',
  ...rows.map((row) => {
    const declaration = declarations.get(row.id);
    const source = `[${cell(row.file)}:${declaration.line}](${link(declaration.path)}#L${declaration.line})`;
    return `| ${row.id} | ${cell(declaration.description)} | ${source} | ${results.get(row.id) ?? 'unexecuted'} |`;
  }),
  '',
].join('\n');
writeFileSync(output, markdown);
