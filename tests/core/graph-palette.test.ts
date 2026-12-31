import assert from 'node:assert/strict';
import { test } from 'vitest';

import { GRAPH_SCHEMES, laneColour, paletteFor, parseGraphScheme } from '../../src/core/graph/palette';

const THEMES = ['light', 'dark'] as const;

test('graph palette: an unknown setting value falls back to the default scheme', () => {
  for (const raw of [undefined, null, 5, '', 'rainbow', 'Muted']) assert.equal(parseGraphScheme(raw), 'default');
});

test('graph palette: every offered scheme is read back from its setting value', () => {
  for (const scheme of GRAPH_SCHEMES) assert.equal(parseGraphScheme(scheme), scheme);
});

test('graph palette: the default scheme keeps the current colours', () => {
  const current = [
    '#4e9af1',
    '#e5604d',
    '#5cc16a',
    '#e0a030',
    '#9b6bd6',
    '#2bb5a8',
    '#d65aa0',
    '#8aa63a',
    '#d9794a',
    '#6f86d6',
    '#c9b038',
    '#5aa0b8',
  ];
  for (const theme of THEMES) {
    assert.deepEqual(paletteFor('default', theme).lanes, current);
    assert.equal(paletteFor('default', theme).uncommitted, '#808080');
  }
});

test('graph palette: every scheme has distinct lane colours in both themes', () => {
  for (const scheme of GRAPH_SCHEMES) {
    for (const theme of THEMES) {
      const { lanes } = paletteFor(scheme, theme);
      assert.ok(lanes.length >= 1, `${scheme}/${theme}`);
      assert.equal(new Set(lanes).size, lanes.length, `${scheme}/${theme}`);
    }
  }
});

test('graph palette: paletteFor returns the palette of the given theme', () => {
  assert.notDeepEqual(paletteFor('colour-blind', 'light'), paletteFor('colour-blind', 'dark'));
  assert.notDeepEqual(paletteFor('muted', 'light'), paletteFor('muted', 'dark'));
});

const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

test('graph palette: every colour is a six-digit hex colour', () => {
  for (const scheme of GRAPH_SCHEMES) {
    for (const theme of THEMES) {
      const { lanes, uncommitted } = paletteFor(scheme, theme);
      for (const c of [...lanes, uncommitted]) assert.match(c, /^#[0-9a-f]{6}$/, `${scheme}/${theme}`);
    }
  }
});

test('graph palette: on the dark theme no lane of any scheme sinks into the background', () => {
  for (const scheme of GRAPH_SCHEMES) {
    for (const c of paletteFor(scheme, 'dark').lanes) assert.ok(luminance(c) > 0.2, `${scheme}: ${c}`);
  }
});

test('graph palette: on the light theme no lane of the colour-blind scheme fades into the background', () => {
  for (const c of paletteFor('colour-blind', 'light').lanes) assert.ok(luminance(c) < 0.75, c);
});

test('graph palette: the two themes of a scheme differ only in the lane that needed a fix', () => {
  const differing = (scheme: 'colour-blind' | 'muted'): number[] => {
    const light = paletteFor(scheme, 'light').lanes;
    const dark = paletteFor(scheme, 'dark').lanes;
    return light.flatMap((c, i) => (c === dark[i] ? [] : [i]));
  };
  assert.deepEqual(differing('muted'), [0]);
  assert.deepEqual(differing('colour-blind'), [6]);
});

test('graph palette: a lane colour cycles through the palette, and an uncommitted line is grey', () => {
  const palette = paletteFor('colour-blind', 'dark');
  const n = palette.lanes.length;
  assert.equal(laneColour(palette, 0, true), palette.lanes[0]);
  assert.equal(laneColour(palette, n + 2, true), palette.lanes[2]);
  assert.equal(laneColour(palette, 1, false), palette.uncommitted);
});

test('graph palette: Catppuccin and Gruvbox have a variant of their own for each theme in every lane', () => {
  for (const scheme of ['catppuccin', 'gruvbox'] as const) {
    const light = paletteFor(scheme, 'light').lanes;
    const dark = paletteFor(scheme, 'dark').lanes;
    assert.equal(light.length, dark.length, scheme);
    for (const [i, c] of light.entries()) assert.notEqual(c, dark[i], `${scheme}: lane ${i}`);
  }
});

test('graph palette: Vivid and Tableau 10 use the same colours on both themes', () => {
  for (const scheme of ['vivid', 'tableau'] as const) {
    assert.deepEqual(paletteFor(scheme, 'light'), paletteFor(scheme, 'dark'), scheme);
  }
});

test('graph palette: the schemes offer the lane counts they are named for', () => {
  const counts = Object.fromEntries(GRAPH_SCHEMES.map((s) => [s, paletteFor(s, 'light').lanes.length]));
  assert.deepEqual(counts, {
    default: 12,
    'colour-blind': 8,
    muted: 9,
    vivid: 8,
    catppuccin: 8,
    gruvbox: 7,
    tableau: 10,
    'carto-safe': 12,
  });
});
