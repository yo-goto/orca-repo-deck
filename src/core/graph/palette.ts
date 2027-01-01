export const GRAPH_SCHEMES = [
  'default',
  'colour-blind',
  'muted',
  'vivid',
  'catppuccin',
  'gruvbox',
  'tableau',
  'carto-safe',
] as const;
export type GraphScheme = (typeof GRAPH_SCHEMES)[number];
export type GraphTheme = 'light' | 'dark';

export type GraphPalette = {
  readonly lanes: readonly string[];
  readonly uncommitted: string;
};

// The same names as `enumLabels` of the setting in `orca-plugin.json`.
export const GRAPH_SCHEME_LABELS: Readonly<Record<GraphScheme, string>> = {
  default: 'Default',
  'colour-blind': 'Colour-blind safe (Okabe-Ito)',
  muted: 'Muted (Paul Tol)',
  vivid: 'Vivid',
  catppuccin: 'Catppuccin (Latte / Mocha)',
  gruvbox: 'Gruvbox',
  tableau: 'Tableau 10',
  'carto-safe': 'CARTO Safe',
};

export const parseGraphScheme = (raw: unknown): GraphScheme => GRAPH_SCHEMES.find((s) => s === raw) ?? 'default';

const GREY = '#808080';

const DEFAULT: GraphPalette = {
  lanes: [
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
  ],
  uncommitted: GREY,
};

// Okabe-Ito. The yellow is too pale on a light background, so the light palette darkens it.
const COLOUR_BLIND_DARK: GraphPalette = {
  lanes: ['#0072b2', '#e69f00', '#009e73', '#d55e00', '#cc79a7', '#56b4e9', '#f0e442', '#7a7a9e'],
  uncommitted: GREY,
};
const COLOUR_BLIND_LIGHT: GraphPalette = {
  lanes: COLOUR_BLIND_DARK.lanes.map((c) => (c === '#f0e442' ? '#b8a000' : c)),
  uncommitted: GREY,
};

// Paul Tol's muted set. Its indigo disappears on a dark background, so the dark palette lightens it.
const MUTED_LIGHT: GraphPalette = {
  lanes: ['#332288', '#88ccee', '#44aa99', '#117733', '#999933', '#ddcc77', '#cc6677', '#882255', '#aa4499'],
  uncommitted: GREY,
};
const MUTED_DARK: GraphPalette = {
  lanes: MUTED_LIGHT.lanes.map((c) => (c === '#332288' ? '#7b6fe0' : c)),
  uncommitted: GREY,
};

const VIVID: GraphPalette = {
  lanes: ['#1e6bff', '#ff3b30', '#00c853', '#ffab00', '#aa00ff', '#00bcd4', '#ff4081', '#76ff03'],
  uncommitted: GREY,
};

// Latte for the light theme and Mocha for the dark theme.
const CATPPUCCIN_LIGHT: GraphPalette = {
  lanes: ['#1e66f5', '#d20f39', '#40a02b', '#fe640b', '#8839ef', '#179299', '#ea76cb', '#df8e1d'],
  uncommitted: GREY,
};
const CATPPUCCIN_DARK: GraphPalette = {
  lanes: ['#89b4fa', '#f38ba8', '#a6e3a1', '#fab387', '#cba6f7', '#94e2d5', '#f5c2e7', '#f9e2af'],
  uncommitted: GREY,
};

const GRUVBOX_LIGHT: GraphPalette = {
  lanes: ['#076678', '#9d0006', '#79740e', '#b57614', '#8f3f71', '#427b58', '#af3a03'],
  uncommitted: GREY,
};
const GRUVBOX_DARK: GraphPalette = {
  lanes: ['#83a598', '#fb4934', '#b8bb26', '#fabd2f', '#d3869b', '#8ec07c', '#fe8019'],
  uncommitted: GREY,
};

const TABLEAU: GraphPalette = {
  lanes: ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'],
  uncommitted: GREY,
};

// CARTO's Safe set. Its indigo, wine and brown sink into a dark background, so the dark palette lightens them.
const CARTO_SAFE_LIGHT: GraphPalette = {
  lanes: [
    '#88ccee',
    '#cc6677',
    '#ddcc77',
    '#117733',
    '#332288',
    '#aa4499',
    '#44aa99',
    '#999933',
    '#882255',
    '#661100',
    '#6699cc',
    '#888888',
  ],
  uncommitted: GREY,
};
const CARTO_SAFE_DARK: GraphPalette = {
  lanes: CARTO_SAFE_LIGHT.lanes.map(
    (c) => ({ '#332288': '#7b6fe0', '#882255': '#c2457f', '#661100': '#b5593b' })[c] ?? c,
  ),
  uncommitted: GREY,
};

const PALETTES: Readonly<Record<GraphScheme, Readonly<Record<GraphTheme, GraphPalette>>>> = {
  default: { light: DEFAULT, dark: DEFAULT },
  'colour-blind': { light: COLOUR_BLIND_LIGHT, dark: COLOUR_BLIND_DARK },
  muted: { light: MUTED_LIGHT, dark: MUTED_DARK },
  vivid: { light: VIVID, dark: VIVID },
  catppuccin: { light: CATPPUCCIN_LIGHT, dark: CATPPUCCIN_DARK },
  gruvbox: { light: GRUVBOX_LIGHT, dark: GRUVBOX_DARK },
  tableau: { light: TABLEAU, dark: TABLEAU },
  'carto-safe': { light: CARTO_SAFE_LIGHT, dark: CARTO_SAFE_DARK },
};

export const paletteFor = (scheme: GraphScheme, theme: GraphTheme): GraphPalette => PALETTES[scheme][theme];

export const laneColour = (palette: GraphPalette, lane: number, committed: boolean): string =>
  (committed ? palette.lanes[lane % palette.lanes.length] : undefined) ?? palette.uncommitted;
