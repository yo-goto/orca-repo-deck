import assert from 'node:assert/strict';
import { test } from 'vitest';

import { DEFAULT_SORTS } from '../../src/core/panel/listquery';
import { initialState, showsIgnored } from '../../src/core/panel/model';
import { parsePrefs, parseViewSettings, usesTree } from '../../src/core/panel/prefs';

const defaults = {
  onlyDirty: false,
  reposBookmarked: false,
  repoBookmarks: [],
  hidden: [],
  skipSeen: [],
  repoView: 'tree',
  fileView: 'tree',
  tab: 'changes',
  tabOrder: ['explorer', 'bookmarks', 'changes', 'branches', 'graph', 'pr'],
  graphRemotes: true,
  showIgnored: undefined,
  bookmarks: {},
  bookmarksChanged: false,
  changesBookmarked: false,
  sort: DEFAULT_SORTS,
  reposR: 0.4,
  bookmarksR: 0.3,
  paneR: 0.55,
  paneOrder: ['repos', 'bookmarks', 'repo'],
  graphLanesW: undefined,
  selected: undefined,
  scroll: undefined,
  reposScroll: undefined,
  closed: [],
};

test('parsePrefs: nothing saved gives the defaults', () => {
  assert.deepEqual(parsePrefs({}), defaults);
});

test('parsePrefs: restores what was saved', () => {
  const saved = {
    onlyDirty: true,
    reposBookmarked: true,
    repoBookmarks: ['/a'],
    hidden: ['/a'],
    skipSeen: ['k'],
    repoView: 'flat',
    fileView: 'flat',
    tab: 'graph',
    tabOrder: ['graph', 'branches', 'changes', 'bookmarks', 'explorer'],
    graphRemotes: false,
    showIgnored: true,
    bookmarks: { '/b': ['src/'] },
    bookmarksChanged: true,
    changesBookmarked: true,
    reposR: 0.2,
    bookmarksR: 0.25,
    paneR: 0.3,
    paneOrder: ['bookmarks', 'repo', 'repos'],
    graphLanesW: 200,
    sort: { changes: 'status', explorer: 'name', bookmarks: 'ext' },
    view: { selected: '/b', scroll: 12, reposScroll: 7, closed: ['g:staged'] },
  };
  const { view, ...rest } = saved;
  assert.deepEqual(parsePrefs(saved), { ...rest, ...view, tabOrder: [...saved.tabOrder, 'pr'] });
});

test('parsePrefs: ignores values of the wrong shape', () => {
  const bad = {
    bookmarks: ['x'],
    bookmarksChanged: 'yes',
    changesBookmarked: 'yes',
    onlyDirty: 'yes',
    reposBookmarked: 'yes',
    repoBookmarks: '/a',
    hidden: [1],
    skipSeen: 'k',
    tab: 'nope',
    reposR: 0,
    bookmarksR: 1,
    paneR: 5,
    view: { scroll: '1', closed: 'x' },
  };
  assert.deepEqual(parsePrefs(bad), defaults);
});

test('parseViewSettings: unknown values fall back to the defaults', () => {
  assert.deepEqual(parseViewSettings({}), {
    prEnabled: false,
    changesLayout: 'vscode',
    clickOpens: false,
    rendersHtml: false,
    fileIcons: false,
    bookmarkPathDisplay: 'start',
    graphScheme: 'default',
    ignoredByDefault: false,
  });
  assert.deepEqual(
    parseViewSettings({ changesLayout: 'split', changesClick: 'open', htmlClick: 'render', fileIcons: 'material' }),
    {
      prEnabled: false,
      changesLayout: 'split',
      clickOpens: true,
      rendersHtml: true,
      fileIcons: true,
      bookmarkPathDisplay: 'start',
      graphScheme: 'default',
      ignoredByDefault: false,
    },
  );
});

test('parseViewSettings: the graph scheme is one of the offered, the default scheme otherwise', () => {
  assert.equal(parseViewSettings({ graphScheme: 'colour-blind' }).graphScheme, 'colour-blind');
  assert.equal(parseViewSettings({ graphScheme: 'muted' }).graphScheme, 'muted');
  assert.equal(parseViewSettings({ graphScheme: 'rainbow' }).graphScheme, 'default');
});

test('parsePrefs: reopens the Bookmarks tab', () => {
  assert.equal(parsePrefs({ tab: 'bookmarks' }).tab, 'bookmarks');
});

test('usesTree: the Explorer and Bookmarks tabs need the file list', () => {
  const tabs = ['explorer', 'bookmarks', 'changes', 'branches', 'graph', 'pr'] as const;
  assert.deepEqual(tabs.filter(usesTree), ['explorer', 'bookmarks']);
});

test('parsePrefs: ignores stored view values of the wrong type', () => {
  const p = parsePrefs({ tab: 'nope', view: { selected: 5, scroll: '3', closed: ['a', 1, null] } });
  assert.deepEqual([p.tab, p.selected, p.scroll, p.closed], ['changes', undefined, undefined, ['a']]);
});

test('the display of bookmark paths is one of the three offered, the front cut off by default', () => {
  assert.equal(parseViewSettings({ bookmarkPathDisplay: 'middle' }).bookmarkPathDisplay, 'middle');
  assert.equal(parseViewSettings({ bookmarkPathDisplay: 'initials' }).bookmarkPathDisplay, 'initials');
  assert.equal(parseViewSettings({ bookmarkPathDisplay: 'end' }).bookmarkPathDisplay, 'start');
});

test('parseViewSettings: PR support is on only when turned on', () => {
  assert.equal(parseViewSettings({ pullRequests: 'on' }).prEnabled, true);
  for (const value of [undefined, 'off', 'yes', true]) {
    assert.equal(parseViewSettings({ pullRequests: value }).prEnabled, false);
  }
});

test('prefs: the width of the lanes column is read, and an unusable one is left to the graph', () => {
  assert.equal(parsePrefs({ graphLanesW: 200 }).graphLanesW, 200);
  for (const bad of [undefined, '200', 10, Number.NaN, Infinity])
    assert.equal(parsePrefs({ graphLanesW: bad }).graphLanesW, undefined);
});

test('the setting only gives the default of showing ignored files; the saved button is read apart', () => {
  assert.equal(parseViewSettings({ showIgnored: 'on' }).ignoredByDefault, true);
  assert.equal(parseViewSettings({ showIgnored: 'off' }).ignoredByDefault, false);
  assert.equal(parsePrefs({ showIgnored: false }).showIgnored, false);
  assert.equal(parsePrefs({ showIgnored: 'on' }).showIgnored, undefined);
});

test('a panel that has read neither the button nor the setting lists no ignored entries', () => {
  assert.equal(showsIgnored(initialState), false);
});
