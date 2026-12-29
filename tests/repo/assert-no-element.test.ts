// A failing assert.equal(element, ...) makes assert stringify the happy-dom tree, which spins the main thread
// until the watchdog kills the whole file and hides every result in it. Compare with `assert.ok(a === b)` instead.
import assert from 'node:assert/strict';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { test } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const PROBE = join(ROOT, 'tests/repo/assert-no-element.probe.ts');

// assert.ok and assert.match are not listed: a failing ok reports the source text, and match takes strings.
const COMPARERS = new Set([
  'equal',
  'strictEqual',
  'notEqual',
  'notStrictEqual',
  'deepEqual',
  'deepStrictEqual',
  'notDeepEqual',
  'notDeepStrictEqual',
]);

const COLLECTIONS = /^(NodeList|HTMLCollection)/;

const loadConfig = (): ts.ParsedCommandLine => {
  const config = ts.getParsedCommandLineOfConfigFile(join(ROOT, 'tsconfig.json'), undefined, {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: (d) => assert.fail(ts.flattenDiagnosticMessageText(d.messageText, '\n')),
  });
  assert.ok(config);
  return config;
};

// `file:line` of each assert comparison that is given a DOM node, a list of nodes or a collection of them.
const elementAsserts = (program: ts.Program, files: readonly ts.SourceFile[]): string[] => {
  const checker = program.getTypeChecker();
  const holdsNode = (type: ts.Type, depth: number): boolean => {
    if (depth > 4) return false;
    if (type.isUnion()) return type.types.some((t) => holdsNode(t, depth + 1));
    if (type.getProperty('nodeType') && type.getProperty('ownerDocument')) return true;
    if (COLLECTIONS.test(type.getSymbol()?.getName() ?? '')) return true;
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      return checker.getTypeArguments(type as ts.TypeReference).some((t) => holdsNode(t, depth + 1));
    }
    return false;
  };
  const found: string[] = [];
  const visit = (sf: ts.SourceFile, node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'assert' &&
      COMPARERS.has(node.expression.name.text) &&
      node.arguments.slice(0, 2).some((a) => holdsNode(checker.getTypeAtLocation(a), 0))
    ) {
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${relative(ROOT, sf.fileName)}:${line + 1} assert.${node.expression.name.text}`);
    }
    ts.forEachChild(node, (child) => visit(sf, child));
  };
  for (const sf of files) visit(sf, sf);
  return found;
};

test('no test passes a DOM element to an assert', () => {
  const config = loadConfig();
  const program = ts.createProgram(config.fileNames, config.options);
  const tests = join(ROOT, 'tests') + '/';
  const files = program.getSourceFiles().filter((sf) => sf.fileName.startsWith(tests));
  assert.ok(files.length > 0);
  assert.deepEqual(elementAsserts(program, files), []);
});

// Checks `source` as a file next to the tests, and returns where the check reports it.
const reportFor = (source: string): string[] => {
  const config = loadConfig();
  const host = ts.createCompilerHost(config.options);
  const readFile = host.readFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  host.readFile = (file) => (file === PROBE ? source : readFile(file));
  host.fileExists = (file) => file === PROBE || fileExists(file);
  const program = ts.createProgram([PROBE], config.options, host);
  const probe = program.getSourceFile(PROBE);
  assert.ok(probe);
  return elementAsserts(program, [probe]);
};

const HEADER = `import assert from 'node:assert/strict';
declare const el: HTMLElement | null;
declare const other: Element;
declare const list: Element[];
declare const nodes: NodeListOf<Element>;
declare const text: string;
`;

const FLAGGED = [
  'assert.equal(el, null);',
  'assert.strictEqual(other, el);',
  'assert.notEqual(el, undefined);',
  'assert.deepEqual(list, []);',
  'assert.deepEqual([other], list);',
  'assert.notDeepEqual(nodes, undefined);',
  "assert.equal(el, null, 'with a message');",
];

const ALLOWED = [
  'assert.ok(el);',
  'assert.ok(el === null);',
  'assert.ok(el !== other);',
  'assert.equal(el?.textContent, text);',
  'assert.deepEqual(list.map((e) => e.id), []);',
  'assert.equal(nodes.length, 0);',
  'assert.match(text, /a/);',
];

// An assert narrows its argument, so each line gets its own function.
const wrap = (lines: readonly string[]): string => lines.map((line, i) => `const f${i} = () => ${line}`).join('\n');

test('the check names the file and line of an assert that is given an element', () => {
  const first = HEADER.split('\n').length;
  const reported = reportFor(`${HEADER}${wrap(FLAGGED)}\n`);
  assert.deepEqual(
    reported,
    FLAGGED.map((line, i) => `tests/repo/assert-no-element.probe.ts:${first + i} ${line.slice(0, line.indexOf('('))}`),
  );
});

test('the check leaves asserts that compare strings, numbers and booleans alone', () => {
  assert.deepEqual(reportFor(`${HEADER}${wrap(ALLOWED)}\n`), []);
});
