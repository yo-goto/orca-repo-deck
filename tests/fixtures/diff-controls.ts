import type { DiffControls, DiffFile, DiffSides, DocView } from '../../src/core/diff/controls';
import type { DiffMode } from '../../src/core/diff/diff';

export const FILES: Readonly<Record<DiffFile, true>> = {
  text: true,
  document: true,
  'picture-with-lines': true,
  'picture-only': true,
  'no-lines': true,
};
export const SIDES: Readonly<Record<DiffSides, true>> = { both: true, one: true };
export const VIEWS: Readonly<Record<DocView, true>> = { text: true, rendered: true };
export const MODES: Readonly<Record<DiffMode, true>> = { split: true, unified: true };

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
export const EXPECTED: readonly Expected[] = [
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

export const keys = <K extends string>(axis: Readonly<Record<K, true>>): readonly K[] => Object.keys(axis) as K[];

export const MATRIX_CASES = keys(FILES).flatMap((file) =>
  keys(SIDES).flatMap((sides) =>
    keys(VIEWS).flatMap((view) =>
      (['whole', 'cut'] as const).flatMap((cut) =>
        keys(MODES).map((mode) => {
          const row = EXPECTED.find((r) => r[0] === file && r[1] === sides && r[2] === view && r[3] === cut);
          const expected: DiffControls | undefined =
            row === undefined
              ? undefined
              : {
                  body: row[4],
                  views: row[5],
                  layout: row[6] === 'follows' ? mode : 'fixed',
                };
          const id = [file, sides, view, cut, mode].join(' / ');
          const contract =
            expected === undefined ? 'undefined' : [expected.body, expected.views, expected.layout].join(' / ');
          return {
            name: `diff controls: ${id} => ${contract}`,
            state: { file, sides, view, mode, incomplete: cut === 'cut' },
            expected,
          };
        }),
      ),
    ),
  ),
);
