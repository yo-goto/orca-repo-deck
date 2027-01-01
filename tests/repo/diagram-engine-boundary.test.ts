// Pele is reached through the engine adapter only. Its entry points are held by `no-restricted-imports` in .oxlintrc.json;
// a class name is text, which no lint rule reads, so this test holds the class names of its drawings in the adapter.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const SRC = join(ROOT, 'src');
const ADAPTER = join('src', 'dom', 'diagram-engine-pele.ts');

const sources = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sources(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : [],
  );

const outsideAdapter = (pattern: RegExp): readonly string[] =>
  sources(SRC)
    .filter((file) => relative(ROOT, file) !== ADAPTER)
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
    .map((file) => relative(ROOT, file));

test('diagram engine: only the Pele adapter names the classes of the drawings of Pele', () => {
  assert.deepEqual(outsideAdapter(/\.pele-[a-z]/), []);
});
