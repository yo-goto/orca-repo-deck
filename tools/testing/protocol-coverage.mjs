import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const [input, output] = process.argv.slice(2);
if (input === undefined || output === undefined || process.argv.length !== 4) {
  throw new Error('Usage: node tools/testing/protocol-coverage.mjs <calls.jsonl> <report.md> (from the repo root)');
}
if (resolve(input) === resolve(output)) throw new Error('Input and output must be different files');

const root = process.cwd();
const tests = join(root, 'tests');

const parse = (path) => ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);

const requestNames = () => {
  const names = [];
  const visit = (node) => {
    if (ts.isInterfaceDeclaration(node) && node.name.text === 'PluginRequests') {
      for (const member of node.members) {
        const name = member.name;
        if (
          !ts.isPropertySignature(member) ||
          name === undefined ||
          !(ts.isStringLiteralLike(name) || ts.isIdentifier(name))
        ) {
          throw new Error('Unsupported member in PluginRequests');
        }
        names.push(name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(join(root, 'src/protocol/requests.ts')));
  if (names.length === 0) throw new Error('No requests found in PluginRequests');
  if (new Set(names).size !== names.length) throw new Error('Duplicate request in PluginRequests');
  return names;
};

const testFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? testFiles(join(dir, entry.name))
      : entry.name.endsWith('.test.ts')
        ? [join(dir, entry.name)]
        : [],
  );

// Names of requests that a worker test mentions as a string; nothing says it ran or was checked.
const referencedBy = (names) => {
  const wanted = new Set(names);
  const files = new Map();
  for (const path of testFiles(join(tests, 'worker'))) {
    const file = relative(tests, path).split(sep).join('/');
    const visit = (node) => {
      if (ts.isStringLiteralLike(node) && wanted.has(node.text)) {
        files.set(node.text, new Set([...(files.get(node.text) ?? []), file]));
      }
      ts.forEachChild(node, visit);
    };
    visit(parse(path));
  }
  return files;
};

const observedBy = (names) => {
  const wanted = new Set(names);
  const tests = new Map();
  for (const [index, line] of readFileSync(input, 'utf8').split('\n').entries()) {
    if (line.trim() === '') continue;
    const entry = JSON.parse(line);
    if (typeof entry.file !== 'string' || typeof entry.test !== 'string' || !Array.isArray(entry.requests)) {
      throw new Error(`Invalid call record at line ${index + 1}`);
    }
    if (!entry.requests.every((r) => typeof r === 'object' && r !== null && typeof r.name === 'string')) {
      throw new Error(`Invalid call record at line ${index + 1}: requests must be {name, path?, outcome?} objects`);
    }
    for (const name of new Set(entry.requests.map((r) => r.name))) {
      if (wanted.has(name)) tests.set(name, [...(tests.get(name) ?? []), { file: entry.file, test: entry.test }]);
    }
  }
  return tests;
};

const SHOWN_FILES = 3;
const EDITOR_TESTS = 'tests/editor/';
const byText = (a, b) => a.localeCompare(b);
const escape = (text) => text.replaceAll('|', '\\|');
const names = requestNames();
const observed = observedBy(names);
const referenced = referencedBy(names);

const rows = names.map((name) => {
  const seen = observed.get(name) ?? [];
  const named = [...(referenced.get(name) ?? [])].sort(byText);
  const status = seen.length > 0 ? 'observed' : named.length > 0 ? 'referenced' : 'unverified';
  return { name, status, seen, named };
});
const order = { unverified: 0, referenced: 1, observed: 2 };
rows.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
const count = (status) => rows.filter((row) => row.status === status).length;

const summary = `Requests in \`PluginRequests\`: ${rows.length}. Observed: ${count('observed')}. Referenced only: ${count('referenced')}. Unverified: ${count('unverified')}.`;

const lines = [
  '# Protocol coverage report',
  '',
  summary,
  '',
  '- `observed`: a panel or editor test sent the request, according to the recorded calls. This is not a check of the result.',
  '- `referenced`: no panel or editor test sent it, but a worker test names it as a string. Nothing says it ran.',
  '- `unverified`: no recorded call and no mention in a worker test. Absence from the recorded calls is not proof that nothing covers it.',
  '',
  '| Request | Status | Panel tests that sent it | Editor tests that sent it | Worker test files that name it |',
  '|---|---|---|---|---|',
  ...rows.map((row) => {
    const sent = (entries) => {
      const files = [...new Set(entries.map((entry) => entry.file))].sort(byText);
      const shown = files.slice(0, SHOWN_FILES).map(escape);
      const more = files.length > SHOWN_FILES ? [`+${files.length - SHOWN_FILES} more`] : [];
      return entries.length === 0
        ? ''
        : `${entries.length} ${entries.length === 1 ? 'test' : 'tests'} in ${files.length} ${files.length === 1 ? 'file' : 'files'}: ${[...shown, ...more].join(', ')}`;
    };
    const fromEditor = (entry) => entry.file.startsWith(EDITOR_TESTS);
    return `| \`${row.name}\` | ${row.status} | ${sent(row.seen.filter((entry) => !fromEditor(entry)))} | ${sent(row.seen.filter(fromEditor))} | ${row.named.map(escape).join(', ')} |`;
  }),
  '',
];
writeFileSync(output, lines.join('\n'));
console.log(summary);
