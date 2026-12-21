import assert from 'node:assert/strict';
import { test } from 'vitest';

import type { ReviewThread, ThreadPlace } from '../../src/protocol/protocol';

import { parseUnified } from '../../src/core/diff/diff';
import {
  diffThreads,
  isThreadFolded,
  parsePrThreadPages,
  placeThreads,
  readThreads,
  unresolvedCount,
} from '../../src/core/pr-threads';

const NODE = {
  id: 'PRRT_1',
  path: 'a.ts',
  line: 12,
  startLine: 10,
  diffSide: 'RIGHT',
  startDiffSide: 'RIGHT',
  subjectType: 'LINE',
  isResolved: true,
  isOutdated: false,
  comments: {
    totalCount: 3,
    nodes: [
      {
        author: { login: 'alice' },
        body: 'Why?',
        createdAt: '2026-12-15T00:00:00Z',
        url: 'https://github.com/o/r/pull/7#discussion_r1',
      },
      { author: null, body: 'Because', createdAt: null, url: null },
    ],
  },
};

const pages = (...nodes: readonly unknown[]) =>
  JSON.stringify([{ data: { repository: { pullRequest: { reviewThreads: { nodes } } } } }]);

const parsed = (over: Record<string, unknown> = {}): ReviewThread => {
  const r = parsePrThreadPages(pages({ ...NODE, ...over }));
  assert.ok(r.ok && r.value[0] !== undefined);
  return r.value[0];
};

test('pr threads: parses the threads with their place, state and comments', () => {
  assert.deepEqual(parsed(), {
    id: 'PRRT_1',
    path: 'a.ts',
    place: { type: 'lines', side: 'new', line: 12, startLine: 10 },
    resolved: true,
    outdated: false,
    comments: [
      { author: 'alice', body: 'Why?', time: Date.parse('2026-12-15T00:00:00Z') },
      { author: '', body: 'Because' },
    ],
    omitted: 1,
    url: 'https://github.com/o/r/pull/7#discussion_r1',
  });
});

test('pr threads: tells the places apart', () => {
  assert.deepEqual(parsed({ subjectType: 'FILE', line: null }).place, { type: 'file' });
  assert.deepEqual(parsed({ line: null }).place, { type: 'none' });
  assert.deepEqual(parsed({ diffSide: 'LEFT' }).place, { type: 'lines', side: 'old', line: 12 });
  assert.deepEqual(parsed({ startLine: null }).place, { type: 'lines', side: 'new', line: 12 });
  assert.deepEqual(parsed({ startLine: 12 }).place, { type: 'lines', side: 'new', line: 12 });
});

test('pr threads: rejects malformed output', () => {
  for (const text of [
    'nope',
    '{}',
    pages(null),
    pages({ ...NODE, path: 1 }),
    pages({ ...NODE, isResolved: 'no' }),
    pages({ ...NODE, diffSide: 'UP' }),
    pages({ ...NODE, comments: { nodes: [{}] } }),
  ])
    assert.deepEqual(parsePrThreadPages(text), { ok: false, error: 'invalid-threads' });
});

test('pr threads: a diff gets the threads of its file that are not outdated', () => {
  const list = [parsed(), parsed({ path: 'b.ts' }), parsed({ isOutdated: true })];
  assert.deepEqual(diffThreads(list, 'a.ts'), [list[0]]);
  const open = parsed({ isResolved: false });
  assert.equal(unresolvedCount([parsed(), open, open]), 2);
});

const at = (place: ThreadPlace): ReviewThread => ({ ...parsed(), place });
const rows = parseUnified('@@ -10,2 +20,2 @@\n ten\n-old\n+new').rows;

test('pr threads: places a thread on its side of the diff, and the others at the top', () => {
  const old = at({ type: 'lines', side: 'old', line: 11 });
  const fresh = at({ type: 'lines', side: 'new', line: 21 });
  const absent = at({ type: 'lines', side: 'new', line: 11 });
  const file = at({ type: 'file' });
  const none = at({ type: 'none' });
  assert.deepEqual(placeThreads([old, fresh, absent, file, none], rows), {
    top: [absent, file, none],
    lines: [
      { side: 'old', line: 11, threads: [old] },
      { side: 'new', line: 21, threads: [fresh] },
    ],
  });
});

test('pr threads: tells a thread far from every change, which folding would hide', () => {
  const same = (n: number) => Array.from({ length: n }, (_, i) => ` line ${i}`);
  const hunk = (body: readonly string[]) => parseUnified(`@@ -1 +1 @@\n${body.join('\n')}`).rows;
  const on = (line: number, side: 'old' | 'new' = 'new') => ({ side, line, threads: [] });
  // Line 13 is the change: three lines of context are shown on each side of it.
  const long = hunk([...same(12), '-old', '+new', ...same(12)]);
  for (const [line, folded] of [
    [1, true],
    [9, true],
    [10, false],
    [13, false],
    [16, false],
    [17, true],
  ] as const)
    assert.equal(isThreadFolded([on(line)], long), folded, `line ${line}`);
  assert.equal(isThreadFolded([on(13), on(1)], long), true);
  assert.equal(isThreadFolded([], long), false);
  // Ten added lines move the new numbers away from the old ones.
  const shifted = hunk([...Array.from({ length: 10 }, () => '+a'), ...same(20)]);
  assert.equal(isThreadFolded([on(12)], shifted), false);
  assert.equal(isThreadFolded([on(12, 'old')], shifted), true);
});

test('pr threads: leaves out unreadable threads of a diff file', () => {
  const good = parsed();
  const { url: _, ...noUrl } = good;
  const readable: readonly ReviewThread[] = [
    good,
    noUrl,
    { ...good, place: { type: 'file' } },
    { ...good, place: { type: 'none' } },
    { ...good, place: { type: 'lines', side: 'old', line: 1 } },
  ];
  assert.deepEqual(readThreads(readable), readable);
  const broken = [
    null,
    { ...good, id: 1 },
    { ...good, path: 1 },
    { ...good, resolved: 'yes' },
    { ...good, outdated: 'no' },
    { ...good, omitted: '1' },
    { ...good, url: 'javascript:alert(1)' },
    { ...good, place: null },
    { ...good, place: { type: 'other' } },
    { ...good, place: { type: 'other', side: 'new', line: 1 } },
    { ...good, place: { type: 'lines', side: 'up', line: 1 } },
    { ...good, place: { type: 'lines', side: 'new', line: 0 } },
    { ...good, comments: 'x' },
    { ...good, comments: [good.comments[0], null] },
    { ...good, comments: [{ author: 'a' }] },
    { ...good, comments: [{ body: 'b' }] },
  ];
  for (const thread of broken) assert.deepEqual(readThreads([thread]), [], JSON.stringify(thread));
  assert.deepEqual(readThreads('x'), []);
});
