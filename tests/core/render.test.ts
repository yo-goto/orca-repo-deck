import assert from 'node:assert/strict';
import { test } from 'vitest';

import { opensRendered, openTabs } from '../../src/core/repo/render';

test('render: only html files open rendered, and only when chosen', () => {
  for (const path of ['a.html', 'docs/b.HTM']) assert.equal(opensRendered(path, true), true);
  for (const path of ['a.md', 'a.html.bak', 'html', 'a.xhtml']) assert.equal(opensRendered(path, true), false);
  assert.equal(opensRendered('a.html', false), false);
});

test('render: reads the browser tabs, leaving out entries that have no tab', () => {
  const tabs = [
    { browserPageId: 'p1', unifiedTabId: 'u1', url: 'file:///a.html' },
    { browserPageId: 'ghost', url: 'file:///a.html' },
    { browserPageId: 'p2', unifiedTabId: null, url: 'file:///b.html' },
    null,
  ];
  assert.deepEqual(openTabs({ ok: true, result: { tabs } }), [{ pageId: 'p1', url: 'file:///a.html' }]);
  assert.deepEqual(openTabs({ ok: false }), []);
});
