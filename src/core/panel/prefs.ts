import { parseGraphScheme, type GraphScheme } from '../graph/palette';
import { parseBookmarks, type Bookmarks } from '../repo/bookmarks';
import type { ChangesLayout } from '../repo/changes';
import { isRecord } from '../unknown';

import { parseSorts, type Sorts } from './listquery';
import { parsePaneOrder, type MovablePane } from './pane-order';
import { PATH_DISPLAYS, type PathDisplay } from './pathfit';

export const TABS = ['explorer', 'bookmarks', 'changes', 'branches', 'graph', 'pr'] as const;
export type Tab = (typeof TABS)[number];
export type ListView = 'flat' | 'tree';

export const PANE_MIN = 0.1;
export const PANE_MAX = 0.9;

/** Narrowest width of the lanes column of the Graph tab, in px. */
export const LANES_MIN = 32;

const listView = (v: unknown): ListView => (v === 'flat' ? 'flat' : 'tree');

export type StoredPrefs = {
  readonly onlyDirty: boolean;
  readonly reposBookmarked: boolean;
  readonly repoBookmarks: readonly string[];
  readonly hidden: readonly string[];
  readonly skipSeen: readonly string[];
  readonly repoView: ListView;
  readonly fileView: ListView;
  readonly tab: Tab;
  readonly tabOrder: readonly Tab[];
  readonly graphRemotes: boolean;
  /** `undefined` until the user presses the button: Explorer then follows the setting. */
  readonly showIgnored: boolean | undefined;
  readonly bookmarks: Bookmarks;
  readonly bookmarksChanged: boolean;
  readonly changesBookmarked: boolean;
  readonly sort: Sorts;
  readonly reposR: number;
  readonly bookmarksR: number;
  readonly paneR: number;
  readonly paneOrder: readonly MovablePane[];
  /** `undefined` until the user drags it: the column then takes its width from the graph. */
  readonly graphLanesW: number | undefined;
  readonly selected: string | undefined;
  readonly scroll: number | undefined;
  readonly reposScroll: number | undefined;
  readonly closed: readonly string[];
};

export type ViewSettings = {
  readonly prEnabled: boolean;
  readonly changesLayout: ChangesLayout;
  readonly clickOpens: boolean;
  readonly rendersHtml: boolean;
  readonly fileIcons: boolean;
  readonly bookmarkPathDisplay: PathDisplay;
  readonly graphScheme: GraphScheme;
  /** The setting: what Explorer shows until the button is pressed. */
  readonly ignoredByDefault: boolean;
};

const share = (v: unknown, fallback: number): number =>
  typeof v === 'number' && v >= PANE_MIN && v <= PANE_MAX ? v : fallback;

const lanesWidth = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= LANES_MIN ? v : undefined;

const strings = (v: unknown): readonly string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

export const parseTabOrder = (raw: unknown): readonly Tab[] => {
  const saved = Array.isArray(raw) ? raw : [];
  const known = saved.filter((tab): tab is Tab => TABS.some((id) => id === tab));
  return [...new Set([...known, ...TABS])];
};

/** The tabs to show: the PR tab only while PR support is on. */
export const visibleTabs = (order: readonly Tab[], prEnabled: boolean): readonly Tab[] =>
  prEnabled ? order : order.filter((tab) => tab !== 'pr');

export const tabDropSide = (order: readonly Tab[], tab: Tab, target: Tab): 'before' | 'after' | undefined => {
  const from = order.indexOf(tab);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return undefined;
  return from < to ? 'after' : 'before';
};

export const moveTab = (order: readonly Tab[], tab: Tab, target: Tab): readonly Tab[] => {
  const from = order.indexOf(tab);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return order;
  const remaining = order.filter((id) => id !== tab);
  return [...remaining.slice(0, to), tab, ...remaining.slice(to)];
};

export const parsePrefs = (raw: Readonly<Record<string, unknown>>): StoredPrefs => {
  const view = isRecord(raw.view) ? raw.view : {};
  return {
    onlyDirty: raw.onlyDirty === true,
    reposBookmarked: raw.reposBookmarked === true,
    repoBookmarks: strings(raw.repoBookmarks),
    hidden: strings(raw.hidden),
    skipSeen: strings(raw.skipSeen),
    repoView: listView(raw.repoView),
    fileView: listView(raw.fileView),
    tabOrder: parseTabOrder(raw.tabOrder),
    tab: TABS.find((tab) => tab === raw.tab) ?? 'changes',
    graphRemotes: raw.graphRemotes !== false,
    showIgnored: typeof raw.showIgnored === 'boolean' ? raw.showIgnored : undefined,
    bookmarks: parseBookmarks(raw.bookmarks),
    bookmarksChanged: raw.bookmarksChanged === true,
    changesBookmarked: raw.changesBookmarked === true,
    sort: parseSorts(raw.sort),
    reposR: share(raw.reposR, 0.4),
    bookmarksR: share(raw.bookmarksR, 0.3),
    paneR: share(raw.paneR, 0.55),
    paneOrder: parsePaneOrder(raw.paneOrder),
    graphLanesW: lanesWidth(raw.graphLanesW),
    selected: typeof view.selected === 'string' && view.selected ? view.selected : undefined,
    scroll: typeof view.scroll === 'number' ? view.scroll : undefined,
    reposScroll: typeof view.reposScroll === 'number' ? view.reposScroll : undefined,
    closed: strings(view.closed),
  };
};

export const parseViewSettings = (raw: Readonly<Record<string, unknown>>): ViewSettings => {
  return {
    prEnabled: raw.pullRequests === 'on',
    changesLayout: raw.changesLayout === 'split' ? 'split' : 'vscode',
    clickOpens: raw.changesClick === 'open',
    rendersHtml: raw.htmlClick === 'render',
    fileIcons: raw.fileIcons === 'material',
    bookmarkPathDisplay: PATH_DISPLAYS.find((d) => d === raw.bookmarkPathDisplay) ?? 'start',
    graphScheme: parseGraphScheme(raw.graphScheme),
    ignoredByDefault: raw.showIgnored === 'on',
  };
};

export const usesTree = (tab: Tab): boolean => tab === 'explorer' || tab === 'bookmarks';
