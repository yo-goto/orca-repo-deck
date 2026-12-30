import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { repo } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repos.list': () => ({
      root: '/Users/dev/work',
      source: 'workspace:work',
      workspacePath: '/Users/dev/elsewhere',
      blocked: '',
      repos: [repo('api', { unstaged: 1 })],
      skipped: [],
      pending: [],
      tookMs: 1,
    }),
    'repo.files': () => ({ files: [{ path: 'a.ts', changeGroup: 'unstaged', statusLetter: 'M' }], total: 1 }),
  });
});
afterAll(() => panel.close());

test('panel: a repository outside the workspace has no workspace path item', async () => {
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Changes"]'));
  const row = [...panel.document.querySelectorAll('.row')].find(
    (r) => r.querySelector('.fname')?.textContent === 'a.ts',
  )!;
  row.dispatchEvent(new panel.document.defaultView!.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  const items = [...panel.document.querySelectorAll('.menu > .menu-item')].map((e) => e.textContent);
  assert.ok(items.includes('Copy Relative Path'));
  assert.equal(items.includes('Copy Path in Workspace'), false);
});
