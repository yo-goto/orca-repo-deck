import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

import vitestConfig from '../../vitest.config.mts';

const root = fileURLToPath(new URL('../../', import.meta.url));

const readText = (path: string): string => readFileSync(join(root, path), 'utf8');
const readJson = (path: string): unknown => JSON.parse(readText(path));

// A file moves, a script or config keeps the old path, and nothing fails until someone runs it by hand.
const missingPaths = (paths: readonly string[]): readonly string[] =>
  paths.filter((path) => !existsSync(join(root, path.replace(/^\.\//, ''))));

// A path .gitignore excludes is a generated output (tools/preview/out/): a clean checkout does not have it yet.
const isGenerated = (path: string): boolean => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', path], { cwd: root });
    return true;
  } catch {
    return false;
  }
};

const looksLikePath = (token: string): boolean =>
  !token.startsWith('-') && (token.includes('/') || /\.[a-z]+$/.test(token));

const pathsInCommand = (command: string): readonly string[] => command.split(/\s+|&&/).filter(looksLikePath);

// "tests/**/*.test.ts" -> "tests/". A pattern that starts with a glob has no fixed place to check.
const fixedPart = (pattern: string): string => {
  const glob = pattern.search(/[*?{[]/);
  if (glob === -1) return pattern;
  const prefix = pattern.slice(0, glob);
  return prefix.endsWith('/') ? prefix : dirname(prefix) === '.' ? '' : `${dirname(prefix)}/`;
};

const fixedParts = (patterns: readonly string[]): readonly string[] =>
  patterns.map(fixedPart).filter((part) => part !== '');

const strings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const MANIFEST_PATH_KEYS = ['main', 'entry', 'icon', 'path'];

const manifestPaths = (value: unknown): readonly string[] => {
  if (Array.isArray(value)) return value.flatMap(manifestPaths);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) =>
    MANIFEST_PATH_KEYS.includes(key) && typeof child === 'string'
      ? looksLikePath(child)
        ? [child]
        : []
      : manifestPaths(child),
  );
};

type PackageJson = { scripts: Record<string, string> };
type MutatorConfig = { vitestConfig?: string; include?: readonly string[] };
type OxlintConfig = {
  jsPlugins?: readonly unknown[];
  ignorePatterns?: readonly string[];
  overrides?: readonly { files?: readonly string[] }[];
};

const pkg = readJson('package.json') as PackageJson;

test('paths: the check can tell a path that does not exist', () => {
  assert.deepEqual(missingPaths(['core/tsconfig.json', 'src/core/tsconfig.json', './tsconfig.json']), [
    'core/tsconfig.json',
  ]);
  assert.deepEqual(pathsInCommand('pnpm run types && tsc -p tsconfig.json && tsc -p core/tsconfig.json'), [
    'tsconfig.json',
    'core/tsconfig.json',
  ]);
  assert.deepEqual(fixedParts(['tests/**/*.test.ts', 'src/core/**', '**/*.mjs', 'src/protocol/requests.ts']), [
    'tests/',
    'src/core/',
    'src/protocol/requests.ts',
  ]);
});

test('paths: every path a package.json script names exists', () => {
  const named = Object.entries(pkg.scripts).flatMap(([name, command]) =>
    pathsInCommand(command).map((path) => `${name}: ${path}`),
  );
  const missing = Object.entries(pkg.scripts).flatMap(([name, command]) =>
    missingPaths(pathsInCommand(command)).map((path) => `${name}: ${path}`),
  );
  assert.ok(named.length > 0, 'the scripts name at least one path');
  assert.deepEqual(missing, []);
});

test('paths: every tsconfig.json in the repo is checked by the typecheck script', () => {
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*tsconfig.json'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((path) => path !== '');
  const checked = pathsInCommand(pkg.scripts['typecheck'] ?? '');
  assert.ok(listed.length > 1, 'the repo has more than one tsconfig.json');
  assert.deepEqual(
    listed.filter((path) => !checked.includes(path)),
    [],
  );
});

test('paths: the config files point at paths that exist', () => {
  const mutator = readJson('mutator.config.json') as MutatorConfig;
  const oxlint = readJson('.oxlintrc.json') as OxlintConfig;
  const eslintFiles = [...readText('eslint.config.mjs').matchAll(/files:\s*\[([^\]]*)\]/g)].flatMap((match) =>
    [...(match[1] ?? '').matchAll(/'([^']+)'/g)].map((quoted) => quoted[1] ?? ''),
  );
  const references = {
    'mutator.config.json': [
      ...(mutator.vitestConfig === undefined ? [] : [mutator.vitestConfig]),
      ...fixedParts(mutator.include ?? []),
    ],
    '.oxlintrc.json': [
      ...strings(oxlint.jsPlugins),
      ...fixedParts(oxlint.ignorePatterns ?? []),
      ...fixedParts((oxlint.overrides ?? []).flatMap((override) => override.files ?? [])),
    ],
    'eslint.config.mjs': fixedParts(eslintFiles),
    'vitest.config.mts': [...fixedParts(vitestConfig.test?.include ?? []), ...strings(vitestConfig.test?.setupFiles)],
    'orca-plugin.json': manifestPaths(readJson('orca-plugin.json')),
  };
  assert.ok(eslintFiles.length > 0, 'eslint.config.mjs names the files it lints');
  const missing = Object.entries(references).flatMap(([file, paths]) =>
    missingPaths(paths.filter((path) => !path.startsWith('.orca/'))).map((path) => `${file}: ${path}`),
  );
  assert.deepEqual(missing, []);
});

test('paths: the dev scripts and the workflow name only paths that exist', () => {
  const files = [
    ...readdirSync(join(root, 'tools/dev'))
      .filter((name) => name.endsWith('.nu'))
      .map((name) => `tools/dev/${name}`),
    ...readdirSync(join(root, '.github/workflows')).map((name) => `.github/workflows/${name}`),
  ];
  const missing = files.flatMap((file) =>
    missingPaths(
      [...readText(file).matchAll(/(?<![\w./@-])((?:src|tests|tools|docs)\/[\w./-]*[\w/])/g)].map(
        (match) => match[1] ?? '',
      ),
    )
      .filter((path) => !isGenerated(path))
      .map((path) => `${file}: ${path}`),
  );
  assert.deepEqual(missing, []);
});
