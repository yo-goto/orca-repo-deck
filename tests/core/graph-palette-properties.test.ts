import fc from 'fast-check';
import assert from 'node:assert/strict';
import { test } from 'vitest';

import { GRAPH_SCHEMES, laneColour, paletteFor, parseGraphScheme } from '../../src/core/graph/palette';

const scheme = fc.constantFrom(...GRAPH_SCHEMES);
const theme = fc.constantFrom('light' as const, 'dark' as const);

test('invariant: graph-lane-colour-from-palette: any lane gets a colour of the palette, an uncommitted line the grey', () => {
  fc.assert(
    fc.property(scheme, theme, fc.nat(10_000), (s, t, lane) => {
      const palette = paletteFor(s, t);
      assert.ok(palette.lanes.includes(laneColour(palette, lane, true)));
      assert.equal(laneColour(palette, lane, false), palette.uncommitted);
    }),
  );
});

test('invariant: graph-lane-colour-cycles: a lane a palette-length further on has the same colour', () => {
  fc.assert(
    fc.property(scheme, theme, fc.nat(10_000), (s, t, lane) => {
      const palette = paletteFor(s, t);
      assert.equal(laneColour(palette, lane + palette.lanes.length, true), laneColour(palette, lane, true));
    }),
  );
});

test('invariant: graph-scheme-setting-total: any value reads back as an offered scheme, and an offered one as itself', () => {
  fc.assert(
    fc.property(fc.oneof(fc.string(), fc.anything()), (raw) => {
      const parsed = parseGraphScheme(raw);
      assert.ok(GRAPH_SCHEMES.some((s) => s === parsed));
      assert.equal(parseGraphScheme(parsed), parsed);
    }),
  );
  fc.assert(fc.property(scheme, (s) => parseGraphScheme(s) === s));
});
