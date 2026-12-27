import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

type PackageJson = {
  engines?: { node?: string };
  devDependencies: Record<string, string>;
};

const pkg: PackageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

const FLOOR = /^>=(\d+)\.(\d+)\.(\d+)$/;

const floorOf = (range: string | undefined): readonly [number, number, number] => {
  const match = range === undefined ? null : FLOOR.exec(range);
  assert.ok(match !== null, `engines.node must be a lower bound like ">=26.15.1", got ${String(range)}`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const atLeast = (version: readonly number[], floor: readonly number[]): boolean => {
  for (const [i, part] of floor.entries()) {
    const have = version[i] ?? 0;
    if (have !== part) return have > part;
  }
  return true;
};

test('node-engines: the Node that runs the tests satisfies engines.node', () => {
  const floor = floorOf(pkg.engines?.node);
  assert.ok(atLeast(process.versions.node.split('.').map(Number), floor), process.versions.node);
});

test('node-engines: @types/node is the same major as the Node floor', () => {
  const [major] = floorOf(pkg.engines?.node);
  const types = /^\^?(\d+)\./.exec(pkg.devDependencies['@types/node'] ?? '');
  assert.ok(types !== null, 'package.json declares @types/node as a ^major.minor.patch range');
  assert.equal(Number(types[1]), major);
});

test('node-engines: the floor check rejects an older Node', () => {
  assert.equal(atLeast([26, 12, 1], [26, 15, 1]), false);
  assert.equal(atLeast([26, 15, 1], [26, 15, 1]), true);
  assert.equal(atLeast([27, 0, 0], [26, 15, 1]), true);
  assert.equal(atLeast([24, 99, 0], [26, 0, 0]), false);
});
