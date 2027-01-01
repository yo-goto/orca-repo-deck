// What the figures of tools/preview/out/anatomy.html show. Edit this table when a part is added or renamed.
import type { SCENARIOS } from './fixtures';

export type Part = {
  /** A term of GLOSSARY.md. */
  readonly term: string;
  /** The first match is annotated. */
  readonly selector: string;
  /** Which margin holds the number. */
  readonly side: 'left' | 'right';
  /** Outline only the line at this edge of the match, for a part drawn as a pseudo-element. */
  readonly edge?: 'left';
};

export type Figure = {
  readonly name: string;
  readonly title: string;
  readonly scenario: keyof typeof SCENARIOS;
  /** Pressed in order after the scenario's own steps. */
  readonly click?: readonly string[];
  /** Height of the panel. The image is cut down to the parts unless `whole` is set. */
  readonly height: number;
  readonly whole?: true;
  readonly parts: readonly Part[];
};

export const PANEL_WIDTH = 380;

export const FIGURES: readonly Figure[] = [
  {
    name: 'pr-local',
    title: 'Local PR diff',
    scenario: 'prLocal',
    height: 900,
    parts: [{ term: 'Local PR diff', selector: '[aria-label="Files"]', side: 'left' }],
  },
  {
    name: 'regions',
    title: 'Regions',
    whole: true,
    scenario: 'changes',
    height: 1000,
    parts: [
      { term: 'Panel', selector: 'body', side: 'left' },
      { term: 'Header', selector: '.header', side: 'right' },
      { term: 'Notice', selector: '.notice', side: 'left' },
      { term: 'Pane', selector: '.pane', side: 'right' },
      { term: 'Pane header', selector: '.pane-head', side: 'left' },
      { term: 'Pane grip', selector: '.pane-repos .pane-grip', side: 'right' },
      { term: 'Splitter', selector: '.vsplit', side: 'right' },
      { term: 'Tab', selector: '.tab[data-tab="changes"]', side: 'left' },
      { term: 'Section', selector: '.pane-repo details:not(.dir)', side: 'right' },
      { term: 'Folder disclosure', selector: '.pane-repo details.dir > summary', side: 'left' },
      { term: 'Row', selector: '.pane-repo details.dir .row', side: 'right' },
    ],
  },
  {
    name: 'repo-markers',
    title: 'Markers on repos',
    scenario: 'changes',
    height: 760,
    parts: [
      { term: 'Status dot', selector: '.row.repo .dot', side: 'left' },
      { term: 'Count pill', selector: '.row.repo .pill', side: 'right' },
    ],
  },
  {
    name: 'file-markers',
    title: 'Markers on files',
    scenario: 'changes',
    height: 1000,
    parts: [
      { term: 'Section count', selector: '.pane-repo details:not(.dir) > summary .cnt', side: 'right' },
      { term: 'Status letter', selector: '.pane-repo .status-letter', side: 'right' },
    ],
  },
  {
    name: 'ignored-entries',
    title: 'Ignored entries (Show ignored files on)',
    scenario: 'explorerIgnored',
    height: 900,
    parts: [
      { term: 'Ignored entry', selector: '.pane-repo details.dir:has(.dim) > summary', side: 'left' },
      { term: 'Ignored entry', selector: '.pane-repo .row .fname.dim', side: 'right' },
      { term: 'Ignored mark', selector: '.pane-repo .row .status-letter.dim', side: 'right' },
      { term: 'View menu', selector: '.pane-repo .list-tools button[aria-label="View"]', side: 'left' },
    ],
  },
  {
    name: 'header',
    title: 'Header',
    scenario: 'headerSetting',
    height: 260,
    parts: [
      { term: 'Attention button', selector: '.pane-repos .attn-btn', side: 'left' },
      { term: 'Refresh menu', selector: '.pane-repos .pane-head .split-arrow', side: 'right' },
      { term: 'Source line', selector: '.header .root-source', side: 'left' },
    ],
  },
  {
    name: 'graph',
    title: 'Graph and commit',
    scenario: 'graph',
    click: ['.grow:not(.unc)'],
    height: 760,
    parts: [
      { term: 'Lanes column', selector: '.glanes', side: 'left' },
      { term: 'Subject column', selector: '.gsubjects', side: 'right' },
      { term: 'Ref label', selector: '.ref', side: 'right' },
      { term: 'More refs button', selector: '.ref-more', side: 'right' },
      { term: 'Graph bar', selector: '.gfoot', side: 'right' },
    ],
  },
  {
    name: 'graph-filter',
    title: 'Graph filter',
    scenario: 'graph-search-filter',
    height: 560,
    parts: [
      { term: 'Graph filter', selector: '.gfilter', side: 'right' },
      { term: 'Gap link', selector: '.gsvg path.gaplink', side: 'right' },
    ],
  },
  {
    name: 'bookmarks',
    title: 'Staged mark',
    scenario: 'bookmarks',
    height: 920,
    parts: [{ term: 'Staged mark', selector: '.staged-mark', side: 'right' }],
  },
  {
    name: 'bookmark-filter',
    title: 'Bookmark filter',
    scenario: 'changes-bookmark-filter',
    height: 1000,
    parts: [{ term: 'Bookmark filter', selector: '.pane-repos .pane-head button[aria-label="View"]', side: 'right' }],
  },
  {
    name: 'branch-filter',
    title: 'Branch filter',
    scenario: 'branches',
    height: 700,
    parts: [{ term: 'Branch filter', selector: '.pane-repo input[aria-label="Filter by name"]', side: 'right' }],
  },
  {
    name: 'shortened-path',
    title: 'Shortened path',
    scenario: 'bookmark-paths',
    height: 620,
    parts: [{ term: 'Shortened path', selector: '.pane-repo summary > .stitle span:not([class])', side: 'left' }],
  },
  {
    name: 'bookmarks-pane',
    title: 'Bookmarks pane',
    scenario: 'bookmarks-pane',
    height: 620,
    parts: [{ term: 'Bookmarks pane', selector: '.pane-bookmarks', side: 'left' }],
  },
  {
    name: 'menu',
    title: 'Menus',
    scenario: 'changes',
    click: ['.row.repo button[aria-label="Repository actions"]'],
    height: 620,
    parts: [{ term: 'Menu item', selector: '.menu-item', side: 'right' }],
  },
  {
    name: 'tab-drop',
    title: 'Dragging a tab',
    scenario: 'tab-drop-before',
    height: 620,
    parts: [{ term: 'Tab drop marker', selector: '.tab[data-drop-side="before"]', side: 'left', edge: 'left' }],
  },
];

/** Terms under Screen and Markers in GLOSSARY.md that no image shows, each with the reason. */
export const EXCLUDED: Readonly<Record<string, string>> = {
  'Repo search': 'shown only after its header button is pressed',
  'Filtered Graph': 'a state of the whole Graph tab, not a part of it',
  'Gap count': 'shown only in the tooltip of a row, which an image does not show',
  'More actions menu': 'shown only while the Repositories header is too narrow for its buttons',
  'Editor diff view': "Chosen in Orca's editor, which the preview does not draw.",
  'Rendered diff': 'Shown in the Git Diff tab, which these images do not cover.',
  Block: 'A part of a rendered document, not of the panel.',
  'Rendered page': "Shown in Orca's browser tab, which the preview does not draw.",
  'Fold bar': 'A part of a rendered table or list, which these images do not cover.',
  'Change band': 'A part of a rendered diff, which these images do not cover.',
  'Enlarged view': 'Opened over a rendered diff in the Git Diff tab, which these images do not cover.',
  Swipe: 'A mode of the enlarged view, which these images do not cover.',
  'Marks button': 'A button of the enlarged view, which these images do not cover.',
};
