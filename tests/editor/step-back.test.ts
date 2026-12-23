import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { DiffPayload } from '../../src/core/diff/diff';

import { stepBack } from '../../src/editor/step-back';

const HASH = 'a'.repeat(40);
const OLDER = 'b'.repeat(40);
const payload: DiffPayload = {
  title: 'aaaaaaaaaa',
  file: 'src/a.ts',
  diff: '',
  repoPath: '/repo',
  revision: { hash: HASH },
};

type Call = { name: string; input: unknown };

const fake = (
  answers: Record<string, unknown>,
): { request: <T>(n: string, i: unknown) => Promise<T>; calls: Call[] } => {
  const calls: Call[] = [];
  const request = async <T>(name: string, input: unknown): Promise<T> => {
    calls.push({ name, input });
    const answer = answers[name];
    if (answer instanceof Error) throw answer;
    return answer as T;
  };
  return { request, calls };
};

test('step back: a diff that is not of a commit, or has no repository, has none', () => {
  const { request } = fake({});
  const { revision: _, ...working } = payload;
  assert.equal(stepBack(request, working), undefined);
  const { repoPath: __, ...unplaced } = payload;
  assert.equal(stepBack(request, unplaced), undefined);
});

test('step back: asks for the commit before this one and is available when there is one', async () => {
  const { request, calls } = fake({ 'file.revision': { ok: true, hash: OLDER, file: 'src/a.ts' } });
  const step = stepBack(request, payload);
  assert.equal(await step?.available, true);
  assert.deepEqual(calls, [{ name: 'file.revision', input: { path: '/repo', file: 'src/a.ts', before: HASH } }]);
});

test('step back: from a rename it asks with the name the file had before', async () => {
  const { request, calls } = fake({ 'file.revision': { ok: false, reason: 'no-history' } });
  const step = stepBack(request, { ...payload, file: 'new.ts', revision: { hash: HASH, origFile: 'old.ts' } });
  assert.equal(await step?.available, false);
  assert.deepEqual(calls, [{ name: 'file.revision', input: { path: '/repo', file: 'old.ts', before: HASH } }]);
});

test('step back: is not available when the worker fails', async () => {
  const { request } = fake({ 'file.revision': new Error('boom') });
  assert.equal(await stepBack(request, payload)?.available, false);
});

test('step back: running opens the diff of the older commit', async () => {
  const { request, calls } = fake({
    'file.revision': { ok: true, hash: OLDER, file: 'old.ts', origFile: 'older.ts' },
    'file.diff.open': { opened: true },
  });
  assert.equal(await stepBack(request, payload)?.run(), '');
  assert.deepEqual(calls[1], {
    name: 'file.diff.open',
    input: {
      path: '/repo',
      engine: 'plugin',
      file: 'old.ts',
      changeGroup: 'unstaged',
      hash: OLDER,
      origFile: 'older.ts',
    },
  });
});

test('step back: running at the oldest commit opens nothing and says so', async () => {
  const { request, calls } = fake({ 'file.revision': { ok: false, reason: 'no-history' } });
  assert.match((await stepBack(request, payload)?.run()) ?? '', /No older revision/);
  assert.deepEqual(
    calls.map((c) => c.name),
    ['file.revision'],
  );
});

test('step back: running says why the diff could not open', async () => {
  const { request } = fake({
    'file.revision': { ok: true, hash: OLDER, file: 'src/a.ts' },
    'file.diff.open': { opened: false, reason: 'no-workspace' },
  });
  assert.notEqual(await stepBack(request, payload)?.run(), '');
  const failing = fake({ 'file.revision': new Error('boom') });
  assert.equal(await stepBack(failing.request, payload)?.run(), 'boom');
});
