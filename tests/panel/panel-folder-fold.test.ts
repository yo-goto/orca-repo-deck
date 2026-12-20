import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

const PATHS = ['a/b/c/d/f.ts', 'a/b/e/g/h.ts', 'a/b/one.ts', 'a/x/y.ts', 'z/w/i.ts', 'solo/only/j.ts'];
const FILES = [
  ...PATHS.map((path) => ({ path, statusLetter: 'M', changeGroup: 'unstaged' })),
  { path: 'a/s.ts', statusLetter: 'M', changeGroup: 'staged' },
  { path: 'q/s.ts', statusLetter: 'M', changeGroup: 'staged' },
];
const EXPAND = 'Expand All';
const COLLAPSE = 'Collapse All';
const SIBLINGS = 'Collapse Sibling Folders';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'bookmarks', {
    'repo.files': () => ({ files: FILES, total: FILES.length }),
    'repo.tree': () => ({ paths: [...PATHS, 'a/s.ts', 'q/s.ts'], dirs: [], total: PATHS.length + 2 }),
  });
});
beforeEach(async () => {
  await panel.pick('api');
});
afterAll(() => panel.close());

const body = (): Element => panel.document.querySelector('.pane-repo > .pane-body')!;
const tab = (label: string) => panel.click(panel.document.querySelector(`button.tab[aria-label="${label}"]`));
const title = (folder: Element): string => folder.querySelector(':scope > summary .stitle')?.textContent ?? '';
const childFolders = (of: Element): Element[] => [
  ...of.querySelectorAll(':scope > details.dir, :scope > .list > details.dir, :scope > .tree > details.dir'),
];
const named = (folders: Element[], name: string): Element => {
  const found = folders.find((d) => title(d) === name);
  assert.ok(found !== undefined, `no folder ${name}`);
  return found;
};
const isOpen = (folder: Element): boolean => (folder as HTMLDetailsElement).open;
const setOpen = async (folder: Element, open: boolean): Promise<void> => {
  if (isOpen(folder) === open) return;
  (folder as HTMLDetailsElement).open = open;
  folder.dispatchEvent(new panel.document.defaultView!.Event('toggle'));
  await new Promise((r) => setTimeout(r, 0));
};
/** The list holding the top folders of a tree: of the tab, or of one change section. */
const top = (section?: string): Element => {
  if (section === undefined) return body().querySelector('.stack > .list')!;
  const details = [...body().querySelectorAll('details')].find((d) => title(d) === section)!;
  return details;
};
/** The folder at `path`, opening the folders above it to reach it; its own state is left alone. */
const folder = async (path: string, section?: string): Promise<Element> => {
  const names = path.split('/');
  let found = named(childFolders(top(section)), names[0] ?? '');
  for (const name of names.slice(1)) {
    await setOpen(found, true);
    found = named(childFolders(found), name);
  }
  return found;
};
const run = async (path: string, item: string, section?: string): Promise<void> => {
  const target = await folder(path, section);
  await panel.fromMenu(target.querySelector(':scope > summary'), item);
};
const offered = async (path: string): Promise<string[]> => {
  const target = await folder(path);
  const win = panel.document.defaultView!;
  target
    .querySelector(':scope > summary')!
    .dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  const labels = [...panel.document.querySelectorAll('.menu-item')].map((b) => b.textContent ?? '');
  panel.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  return labels;
};
const states = async (paths: readonly string[], section?: string): Promise<boolean[]> => {
  const out: boolean[] = [];
  for (const path of paths) out.push(isOpen(await folder(path, section)));
  return out;
};

test('panel: expand all opens every folder below', async () => {
  await tab('Explorer');
  await run('a', COLLAPSE);
  await run('a', EXPAND);
  // Read from the top down without opening anything on the way.
  const a = named(childFolders(top()), 'a');
  const b = named(childFolders(a), 'b');
  const c = named(childFolders(b), 'c');
  assert.deepEqual([a, b, c, named(childFolders(c), 'd')].map(isOpen), [true, true, true, true]);
});

test('panel: collapse all closes the folder and every folder below', async () => {
  await tab('Explorer');
  await run('a', EXPAND);
  await run('a/b', COLLAPSE);
  assert.deepEqual(await states(['a', 'a/b']), [true, false]);
  await setOpen(await folder('a/b'), true);
  assert.deepEqual(await states(['a/b/c', 'a/b/e']), [false, false]);
});

test('panel: the folds survive a redraw', async () => {
  await tab('Explorer');
  await run('a', EXPAND);
  await tab('Changes');
  await tab('Explorer');
  assert.deepEqual(await states(['a', 'a/b', 'a/b/c', 'a/b/c/d']), [true, true, true, true]);
});

test('panel: collapse sibling folders closes only the siblings', async () => {
  await tab('Explorer');
  await run('a', EXPAND);
  await run('a/b/c', SIBLINGS);
  assert.deepEqual(await states(['a/b/c', 'a/b/c/d']), [true, true]);
  assert.deepEqual(await states(['a/b/e']), [false]);
  await setOpen(await folder('a/b/e'), true);
  assert.deepEqual(await states(['a/b/e/g']), [false]);
});

test('panel: collapse sibling folders leaves other levels as they are', async () => {
  await tab('Explorer');
  await run('a', EXPAND);
  await run('z', EXPAND);
  await run('a/b/c', SIBLINGS);
  assert.deepEqual(await states(['a', 'a/b', 'a/x', 'z', 'z/w']), [true, true, true, true, true]);
});

test('panel: a folder without siblings has no collapse siblings item', async () => {
  await tab('Explorer');
  const items = await offered('solo/only');
  assert.equal(items.includes(EXPAND), true);
  assert.equal(items.includes(SIBLINGS), false);
});

test('panel: collapse sibling folders stays within its section', async () => {
  await tab('Changes');
  await run('a', EXPAND, 'Staged');
  await run('a', EXPAND, 'Changes');
  await run('z', EXPAND, 'Changes');
  await run('a', SIBLINGS, 'Changes');
  assert.deepEqual(await states(['a', 'z'], 'Changes'), [true, false]);
  assert.deepEqual(await states(['a', 'q'], 'Staged'), [true, true]);
});

test('panel: the folder menus of the file tabs offer expand and collapse all', async () => {
  for (const name of ['Explorer', 'Changes']) {
    await tab(name);
    const win = panel.document.defaultView!;
    body()
      .querySelector('details.dir > summary')!
      .dispatchEvent(new win.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    const labels = [...panel.document.querySelectorAll('.menu-item')].map((b) => b.textContent);
    assert.deepEqual([labels.includes(EXPAND), labels.includes(COLLAPSE)], [true, true], name);
    panel.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape' }));
  }
});

test('panel: bookmarked folders collapse their siblings as one level', async () => {
  await tab('Explorer');
  for (const name of ['a', 'z']) {
    const row = named(childFolders(top()), name);
    await panel.click(row.querySelector(':scope > summary button[aria-label^="Bookmark:"]'));
  }
  await tab('Bookmarks');
  await run('a', EXPAND);
  assert.deepEqual(await states(['a', 'a/b', 'a/b/c']), [true, true, true]);
  await run('z', EXPAND);
  await run('a', SIBLINGS);
  assert.deepEqual(await states(['a', 'a/b', 'z']), [true, true, false]);
  await setOpen(await folder('z'), true);
  assert.deepEqual(await states(['z/w']), [false]);
});

const bookmarkButton = (within: Element): Element | null =>
  within.querySelector(':scope > summary button[aria-label^="Bookmark:"]');

test('panel: a bookmarked repo folder shares its siblings with bookmarked folders', async () => {
  await tab('Explorer');
  await panel.click(body().querySelector('button.repo-folder-bm'));
  await tab('Bookmarks');
  // `a` and `z` are bookmarked above, and are listed again as folders of the repo.
  const folders = (): Element[] => childFolders(top());
  for (const d of folders()) await setOpen(d, true);
  const solo = named(folders(), 'solo');
  await panel.fromMenu(solo.querySelector(':scope > summary'), SIBLINGS);
  assert.deepEqual(
    folders().map((d) => [title(d), isOpen(d)]),
    folders().map((d) => [title(d), title(d) === 'solo']),
  );
});

test('panel: collapse sibling folders stays within its repo', async () => {
  await tab('Explorer');
  await panel.pick('web');
  for (const name of ['a', 'z']) {
    const button = bookmarkButton(named(childFolders(top()), name));
    if (button?.getAttribute('aria-pressed') !== 'true') await panel.click(button);
  }
  await panel.click(panel.document.querySelector('.header button[aria-label="Bookmarks of all repos"]'));
  const headings = (): Element[] => [...panel.document.querySelectorAll('.all-bookmarks-body > .list > details')];
  const rows = async (repo: string): Promise<Element[]> => {
    const heading = named(headings(), repo);
    await setOpen(heading, true);
    return childFolders(heading.querySelector(':scope > .tree > .stack')!);
  };
  for (const repo of ['api', 'web']) for (const d of await rows(repo)) await setOpen(d, true);
  await panel.fromMenu(named(await rows('web'), 'a').querySelector(':scope > summary'), SIBLINGS);
  assert.equal(isOpen(named(await rows('web'), 'z')), false);
  assert.equal(isOpen(named(await rows('api'), 'z')), true);
});
