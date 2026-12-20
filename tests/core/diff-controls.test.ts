import assert from 'node:assert/strict';
import { test } from 'vitest';

import {
  diffControls,
  diffShape,
  type DiffControls,
  type DiffFile,
  type DiffSides,
  type DocView,
} from '../../src/core/diff/controls';
import type { DiffMode } from '../../src/core/diff/diff';

const FILES: Readonly<Record<DiffFile, true>> = {
  text: true,
  document: true,
  'picture-with-lines': true,
  'picture-only': true,
  'no-lines': true,
};
const SIDES: Readonly<Record<DiffSides, true>> = { both: true, one: true };
const VIEWS: Readonly<Record<DocView, true>> = { text: true, rendered: true };
const MODES: Readonly<Record<DiffMode, true>> = { split: true, unified: true };

type Expected = readonly [
  file: DiffFile,
  sides: DiffSides,
  chosen: DocView,
  truncated: 'whole' | 'cut',
  body: DiffControls['body'],
  views: DiffControls['views'],
  layout: 'follows' | 'fixed',
];

// `follows`: the Split / Unified buttons are offered and the choice arranges the body.
// prettier-ignore
const EXPECTED: readonly Expected[] = [
  ['text',               'both', 'text',     'whole', 'table',    'none',              'follows'],
  ['text',               'both', 'text',     'cut',   'table',    'none',              'follows'],
  ['text',               'both', 'rendered', 'whole', 'table',    'none',              'follows'],
  ['text',               'both', 'rendered', 'cut',   'table',    'none',              'follows'],
  ['text',               'one',  'text',     'whole', 'table',    'none',              'follows'],
  ['text',               'one',  'text',     'cut',   'table',    'none',              'follows'],
  ['text',               'one',  'rendered', 'whole', 'table',    'none',              'follows'],
  ['text',               'one',  'rendered', 'cut',   'table',    'none',              'follows'],
  ['document',           'both', 'text',     'whole', 'table',    'open',              'follows'],
  ['document',           'both', 'text',     'cut',   'table',    'rendered-disabled', 'follows'],
  ['document',           'both', 'rendered', 'whole', 'document', 'open',              'follows'],
  ['document',           'both', 'rendered', 'cut',   'table',    'rendered-disabled', 'follows'],
  ['document',           'one',  'text',     'whole', 'table',    'open',              'follows'],
  ['document',           'one',  'text',     'cut',   'table',    'rendered-disabled', 'follows'],
  ['document',           'one',  'rendered', 'whole', 'document', 'open',              'fixed'],
  ['document',           'one',  'rendered', 'cut',   'table',    'rendered-disabled', 'follows'],
  ['picture-with-lines', 'both', 'text',     'whole', 'table',    'open',              'follows'],
  ['picture-with-lines', 'both', 'text',     'cut',   'table',    'open',              'follows'],
  ['picture-with-lines', 'both', 'rendered', 'whole', 'pictures', 'open',              'follows'],
  ['picture-with-lines', 'both', 'rendered', 'cut',   'pictures', 'open',              'follows'],
  ['picture-with-lines', 'one',  'text',     'whole', 'table',    'open',              'follows'],
  ['picture-with-lines', 'one',  'text',     'cut',   'table',    'open',              'follows'],
  ['picture-with-lines', 'one',  'rendered', 'whole', 'pictures', 'open',              'follows'],
  ['picture-with-lines', 'one',  'rendered', 'cut',   'pictures', 'open',              'follows'],
  ['picture-only',       'both', 'text',     'whole', 'pictures', 'none',              'follows'],
  ['picture-only',       'both', 'text',     'cut',   'pictures', 'none',              'follows'],
  ['picture-only',       'both', 'rendered', 'whole', 'pictures', 'none',              'follows'],
  ['picture-only',       'both', 'rendered', 'cut',   'pictures', 'none',              'follows'],
  ['picture-only',       'one',  'text',     'whole', 'pictures', 'none',              'follows'],
  ['picture-only',       'one',  'text',     'cut',   'pictures', 'none',              'follows'],
  ['picture-only',       'one',  'rendered', 'whole', 'pictures', 'none',              'follows'],
  ['picture-only',       'one',  'rendered', 'cut',   'pictures', 'none',              'follows'],
  ['no-lines',           'both', 'text',     'whole', 'message',  'none',              'fixed'],
  ['no-lines',           'both', 'text',     'cut',   'message',  'none',              'fixed'],
  ['no-lines',           'both', 'rendered', 'whole', 'message',  'none',              'fixed'],
  ['no-lines',           'both', 'rendered', 'cut',   'message',  'none',              'fixed'],
  ['no-lines',           'one',  'text',     'whole', 'message',  'none',              'fixed'],
  ['no-lines',           'one',  'text',     'cut',   'message',  'none',              'fixed'],
  ['no-lines',           'one',  'rendered', 'whole', 'message',  'none',              'fixed'],
  ['no-lines',           'one',  'rendered', 'cut',   'message',  'none',              'fixed'],
];

const keys = <K extends string>(axis: Readonly<Record<K, true>>): readonly K[] => Object.keys(axis) as K[];

test('diff controls: every combination of kind, view and layout', () => {
  const every = keys(FILES).flatMap((file) =>
    keys(SIDES).flatMap((sides) =>
      keys(VIEWS).flatMap((view) => ['whole', 'cut'].map((cut) => [file, sides, view, cut].join(' '))),
    ),
  );
  assert.deepEqual(EXPECTED.map((row) => row.slice(0, 4).join(' ')).sort(), every.sort());
  for (const [file, sides, view, cut, body, views, layout] of EXPECTED)
    for (const mode of keys(MODES))
      assert.deepEqual(
        diffControls({ file, sides, view, mode, incomplete: cut === 'cut' }),
        { body, views, layout: layout === 'follows' ? mode : 'fixed' },
        [file, sides, view, cut, mode].join(' '),
      );
});

const LINES = '@@ -1 +1 @@\n-a\n+b';
const BINARY = 'Binary files a/p.png and b/p.png differ';

test('diff controls: reads the kind and the sides from the payload', () => {
  const shape = (file: string, diff: string, pictured = false) =>
    diffShape({
      title: '',
      file,
      diff,
      ...(pictured ? { images: { data: {}, before: {}, after: { [file]: 'i' } } } : {}),
    });
  assert.deepEqual(shape('a.ts', LINES), { file: 'text', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.md', LINES), { file: 'document', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.html', LINES), { file: 'document', sides: 'both', incomplete: false });
  assert.deepEqual(shape('a.md', '@@ -0,0 +1 @@\n+b'), { file: 'document', sides: 'one', incomplete: false });
  assert.deepEqual(shape('a.md', '@@ -1 +0,0 @@\n-a'), { file: 'document', sides: 'one', incomplete: false });
  assert.deepEqual(shape('i.svg', LINES, true), { file: 'picture-with-lines', sides: 'both', incomplete: false });
  assert.deepEqual(shape('p.png', BINARY, true), { file: 'picture-only', sides: 'one', incomplete: false });
  assert.deepEqual(shape('p.png', BINARY), { file: 'no-lines', sides: 'one', incomplete: false });
  assert.deepEqual(shape('a.md', ''), { file: 'no-lines', sides: 'one', incomplete: false });
  for (const cut of [{ truncated: true }, { excerpt: true }])
    assert.equal(diffShape({ title: '', file: 'a.md', diff: LINES, ...cut }).incomplete, true);
});
