import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import type { ChangedFile } from '../../src/protocol/protocol';

import { mountPanel, type MountedPanel } from './panel-harness';
import { setTree } from './view-menu';

const change = (
  path: string,
  changeGroup: ChangedFile['changeGroup'],
  statusLetter: string,
  origPath?: string,
): ChangedFile => ({ path, changeGroup, statusLetter, ...(origPath === undefined ? {} : { origPath }) });

const FILES: readonly ChangedFile[] = [
  change('src/session.ts', 'unstaged', 'M'),
  change('src/added.ts', 'staged', 'A'),
  change('src/fresh.ts', 'untracked', '?'),
  change('src/clash.ts', 'conflict', 'U'),
  change('src/gone.ts', 'unstaged', 'D'),
  change('src/staged-gone.ts', 'staged', 'D'),
  change('src/new-name.ts', 'staged', 'R', 'src/old-name.ts'),
  change('src/back.ts', 'staged', 'D'),
  change('src/back.ts', 'untracked', '?'),
  change('src/with space.ts', 'unstaged', 'M'),
];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: FILES, total: FILES.length }),
  });
});
beforeEach(async () => {
  await panel.pick('api');
  await panel.click(panel.document.querySelector('button.tab[aria-label="Changes"]'));
});
afterAll(() => panel.close());

const rows = (name: string): Element[] =>
  [...panel.document.querySelectorAll('.pane-repo > .pane-body .row')].filter(
    (r) => r.querySelector('.fname')?.textContent === name,
  );

/** What the row puts on the drag, or `undefined` when it cannot be dragged. */
const dragged = async (row: Element): Promise<Record<string, string> | undefined> => {
  if (row.getAttribute('draggable') !== 'true') return undefined;
  const data: Record<string, string> = {};
  const DragEvent = panel.document.defaultView!.Event;
  const ev = Object.assign(new DragEvent('dragstart', { bubbles: true }), {
    dataTransfer: { setData: (k: string, v: string) => (data[k] = v) },
  });
  row.dispatchEvent(ev);
  return data;
};

test('panel: a changes file row drags its agent reference', async () => {
  for (const name of ['session.ts', 'added.ts', 'fresh.ts', 'clash.ts']) {
    assert.deepEqual(await dragged(rows(name)[0]!), { 'text/plain': `@api/src/${name}` }, name);
  }
});

test('panel: a changes file row quotes a path with a space', async () => {
  assert.deepEqual(await dragged(rows('with space.ts')[0]!), { 'text/plain': '@"api/src/with space.ts"' });
});

test('panel: a deleted changes row is not draggable', async () => {
  for (const name of ['gone.ts', 'staged-gone.ts']) {
    assert.equal(await dragged(rows(name)[0]!), undefined, name);
  }
});

test('panel: a renamed changes row drags the new path only', async () => {
  assert.deepEqual(await dragged(rows('new-name.ts')[0]!), { 'text/plain': '@api/src/new-name.ts' });
});

test('panel: a recreated file row is draggable', async () => {
  const back = rows('back.ts');
  assert.equal(back.length, 2);
  for (const r of back) assert.deepEqual(await dragged(r), { 'text/plain': '@api/src/back.ts' });
});

test('panel: a changes file row drags the same reference in the tree view', async () => {
  await setTree(panel, true);
  assert.deepEqual(await dragged(rows('session.ts')[0]!), { 'text/plain': '@api/src/session.ts' });
  assert.equal(await dragged(rows('gone.ts')[0]!), undefined);
  await setTree(panel, false);
});

test('panel: a changes folder row is not draggable, like an explorer folder row', async () => {
  await setTree(panel, true);
  const summary = panel.document.querySelector('.pane-repo > .pane-body details.dir > summary')!;
  assert.notEqual(summary.getAttribute('draggable'), 'true');
  assert.notEqual(summary.closest('details')!.getAttribute('draggable'), 'true');
  await setTree(panel, false);
});
