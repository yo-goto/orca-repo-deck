import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { SCENARIOS } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';
import { setTree, setView, switchView, viewChecked } from './view-menu';

const ROOT = '/Users/dev/work';
const API = `${ROOT}/api`;
const scan = SCENARIOS.changes.handlers['repos.list']!(undefined);
let agents: { terminalId: string; title: string; agent: string }[] = [];
let fetchFailsFor: string | undefined;

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes', {
    'repos.list': () => scan,
    'agents.targets': () => ({ agents, chats: 0 }),
    'file.open': () => ({ opened: true }),
    'file.reveal': () => ({ opened: true }),
    'file.sendToAgent': () => ({ accepted: true }),
    'file.diff.open': () => ({ opened: true }),
    'file.stage': () => ({ ok: true }),
    'repo.open': () => ({ opened: true }),
    'repo.fetch': (input) =>
      fetchFailsFor !== undefined && (input as { path: string }).path.endsWith(fetchFailsFor)
        ? { ok: false, error: 'no remote' }
        : { ok: true },
    'trust.add': () => ({ ok: true }),
  });
});
beforeEach(() => {
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const $ = (selector: string, root: ParentNode = panel.document): HTMLElement | null => root.querySelector(selector);
const $$ = (selector: string): HTMLElement[] => [...panel.document.querySelectorAll<HTMLElement>(selector)];
const button = (label: string, root?: ParentNode) => $(`button[aria-label="${label}"]`, root);
const tab = (label: string) => panel.click($(`button.tab[aria-label="${label}"]`));
const rowNamed = (name: string): HTMLElement =>
  $$('.row').find((i) => (i.querySelector('.fname') ?? i.querySelector('.title'))?.textContent === name)!;
const folder = (name: string): HTMLElement =>
  $$('details.dir > summary').find((s) => s.querySelector('.stitle')?.textContent === name)!;
const text = () => $('#app')!.textContent;
const fetchAll = async (): Promise<void> => {
  await panel.click(button('Refresh and fetch menu'));
  await panel.click(
    [...panel.document.querySelectorAll<HTMLElement>('.menu [role="menuitem"]')].find((el) =>
      el.textContent.startsWith('Fetch'),
    )!,
  );
};
const fire = async (el: Element, type: string, props: Record<string, unknown> = {}): Promise<void> => {
  const event = new panel.document.defaultView!.Event(type);
  Object.assign(event, props);
  el.dispatchEvent(event);
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const choose = async (value: string): Promise<void> => {
  const select = $('.pane-repo select') as HTMLSelectElement;
  select.value = value;
  await fire(select, 'change');
};

test('panel: a changed file row stages, opens and shows the native diff', async () => {
  await panel.click(button('Stage (git add)', rowNamed('session.ts')));
  assert.deepEqual(panel.requests('file.stage'), [{ path: API, op: 'stage', files: ['src/auth/session.ts'] }]);
  await panel.click(button('Open file', rowNamed('session.ts')));
  assert.deepEqual(panel.requests('file.open'), [{ repoPath: API, file: 'src/auth/session.ts' }]);
  await panel.fromMenu(rowNamed('session.ts'), 'Open Native Diff');
  assert.deepEqual(panel.requests('file.diff.open'), [
    { path: API, file: 'src/auth/session.ts', changeGroup: 'unstaged', engine: 'native' },
  ]);
});

test('panel: the open button asks for the repo workspace', async () => {
  await panel.click(button('Open the repo workspace'));
  assert.deepEqual(panel.requests('repo.open'), [{ path: API }]);
});

test('panel: the list and tree buttons are remembered for files and repos', async () => {
  await setTree(panel, false);
  assert.equal(panel.storage.get('fileView'), 'flat');
  assert.equal(rowNamed('session.ts').querySelector('.desc')?.textContent, 'src/auth');
  await setTree(panel, true);
  assert.equal(panel.storage.get('fileView'), 'tree');
  await setView(panel, $('.pane-repos .pane-head')!, 'Tree by folder', false);
  assert.equal(panel.storage.get('repoView'), 'flat');
  await setView(panel, $('.pane-repos .pane-head')!, 'Tree by folder', true);
  assert.equal(panel.storage.get('repoView'), 'tree');
});

test('panel: an explorer file can be opened, revealed and dragged', async () => {
  await tab('Explorer');
  await panel.click(rowNamed('README.md'));
  await panel.fromMenu(rowNamed('README.md'), 'Reveal in Explorer');
  assert.deepEqual(panel.requests('file.open'), [{ repoPath: API, file: 'README.md' }]);
  assert.deepEqual(panel.requests('file.reveal'), [{ repoPath: API, file: 'README.md' }]);
  const data: Record<string, string> = {};
  await fire(rowNamed('README.md'), 'dragstart', {
    dataTransfer: { setData: (k: string, v: string) => (data[k] = v) },
  });
  assert.deepEqual(data, { 'text/plain': '@api/README.md' });
});

test('panel: sending a file goes to the only agent, or asks which one', async () => {
  const send = () => panel.fromMenu(rowNamed('README.md'), 'Send to Agent');
  await send();
  assert.match(text(), /agent/i);
  assert.deepEqual(panel.requests('file.sendToAgent'), []);
  agents = [{ terminalId: 't1', title: 'one', agent: 'claude' }];
  await send();
  agents = [...agents, { terminalId: 't2', title: 'two', agent: 'codex' }];
  await send();
  await panel.click($$('.menu-item')[1]!);
  assert.ok($('.menu') === null);
  assert.deepEqual(panel.requests('file.sendToAgent'), [
    { repoPath: API, file: 'README.md', terminalId: 't1' },
    { repoPath: API, file: 'README.md', terminalId: 't2' },
  ]);
});

test('panel: bookmarks can be added, listed, filtered and removed', async () => {
  await panel.click(button('Bookmark: show it in the Bookmarks tab', rowNamed('README.md')));
  await panel.click(button('Bookmark: show it in the Bookmarks tab', folder('src')));
  assert.deepEqual(panel.storage.get('bookmarks'), { [API]: ['README.md', 'src/'] });
  await tab('Bookmarks');
  assert.ok(folder('src') !== undefined);
  assert.ok(rowNamed('README.md') !== undefined);
  await switchView(panel, $('.pane-repo')!, 'Only with changes');
  assert.equal(panel.storage.get('bookmarksChanged'), true);
  assert.ok(rowNamed('README.md') === undefined);
  await switchView(panel, $('.pane-repo')!, 'Only with changes');
  await panel.click(button('Remove the bookmark', rowNamed('README.md')));
  await panel.click(button('Remove the bookmark', folder('src')));
  assert.deepEqual(panel.storage.get('bookmarks'), {});
  assert.match(text(), /No bookmarks\./);
});

test('panel: a graph file opens its diff at that commit', async () => {
  await tab('Graph');
  await panel.click($$('.grow').find((r) => r.textContent.includes('describe the session lifetime'))!);
  await panel.click(rowNamed('refresh.ts'));
  assert.deepEqual(panel.requests('file.diff.open'), [
    { path: API, engine: 'plugin', file: 'src/auth/refresh.ts', changeGroup: 'unstaged', hash: 'c6' },
  ]);
});

test('panel: the splitter keys resize the commit list and are remembered', async () => {
  await fire($('.pane-repo + .vsplit')!, 'keydown', { key: 'ArrowDown' });
  const share = panel.storage.get('paneR') as number;
  assert.ok(share > 0.55);
  assert.equal(parseFloat($('.pane-repo')!.style.flex), Number(share.toFixed(2)));
});

test('panel: the branch filter and the remotes box reload the graph', async () => {
  await choose('main');
  await panel.click($('.gtools button[aria-label="View"]'));
  await panel.click($('.menu [role="menuitemcheckbox"]'));
  assert.equal(panel.storage.get('graphRemotes'), false);
  assert.ok($('.gtools button[aria-label="View"]')!.classList.contains('has-dot'));
  assert.deepEqual(panel.requests('repo.graph'), [
    { path: API, limit: 300, remotes: true, branch: 'main' },
    { path: API, limit: 300, remotes: false, branch: 'main' },
  ]);
});

test('panel: the uncommitted row goes to the changes tab', async () => {
  await choose('');
  await panel.click($('.grow.unc'));
  assert.equal(panel.storage.get('tab'), 'changes');
  assert.ok($('#commit-msg'));
});

test('panel: hiding a repo is remembered and can be shown again', async () => {
  await panel.click(rowNamed('docs').querySelector('.hide-btn'));
  assert.deepEqual(panel.storage.get('hidden'), [`${ROOT}/docs`]);
  assert.ok(rowNamed('docs') === undefined);
  const counter = () => $('.pane-repos > .pane-head button[aria-label^="1 hidden"]');
  assert.equal(counter()!.textContent, '1');
  assert.equal(counter()!.getAttribute('aria-pressed'), 'false');
  await panel.click(counter());
  assert.equal(counter()!.getAttribute('aria-pressed'), 'true');
  assert.ok(rowNamed('docs').classList.contains('hidden'));
  await panel.click(rowNamed('docs').querySelector('.hide-btn'));
  assert.deepEqual(panel.storage.get('hidden'), []);
});

test('panel: "only with changes" in the Repositories header View menu hides clean repos', async () => {
  const head = () => $('.pane-repos .pane-head')!;
  assert.equal(await viewChecked(panel, head(), 'Only with changes'), false);
  await switchView(panel, head(), 'Only with changes');
  assert.equal(await viewChecked(panel, head(), 'Only with changes'), true);
  assert.equal(panel.storage.get('onlyDirty'), true);
  assert.ok(rowNamed('docs') === undefined);
  await switchView(panel, head(), 'Only with changes');
  assert.equal(await viewChecked(panel, head(), 'Only with changes'), false);
  assert.ok(rowNamed('docs') !== undefined);
});

test('panel: only toggle buttons have a pressed state, and disclosure buttons an expanded one', async () => {
  assert.equal(button('Refresh all repos')!.hasAttribute('aria-pressed'), false);
  const discard = () => button('Discard changes', rowNamed('session.ts'))!;
  assert.equal(discard().getAttribute('aria-expanded'), 'false');
  assert.equal(discard().hasAttribute('aria-pressed'), false);
  await panel.click(discard());
  assert.equal(discard().getAttribute('aria-expanded'), 'true');
  await panel.click(discard());
  assert.equal(discard().getAttribute('aria-expanded'), 'false');
});

test('panel: trusting a skipped folder adds it and rescans', async () => {
  await panel.click($$('.trust-btn').at(-1)!);
  assert.deepEqual(panel.requests('trust.add'), [{ path: '/Users/dev/vendor-sdk' }]);
  assert.equal(panel.requests('repos.list').length, 1);
});

test('panel: fetch all fetches each visible repo once, then rescans', async () => {
  await fetchAll();
  const paths = (panel.requests('repo.fetch') as { path: string }[]).map((i) => i.path);
  assert.deepEqual(paths.sort(), scan.repos.map((r) => r.path).sort());
  assert.equal(panel.requests('repos.list').length, 1);
});

const NOTE_EXPIRY_MS = 8_000;

const fetchAllCountingNoteTimers = async (): Promise<number> => {
  const real = globalThis.setTimeout;
  let scheduled = 0;
  globalThis.setTimeout = ((fn: () => void, ms?: number, ...args: unknown[]) => {
    if (ms !== NOTE_EXPIRY_MS) return real(fn, ms, ...args);
    scheduled++;
    return real(() => undefined, 0);
  }) as typeof setTimeout;
  try {
    await fetchAll();
  } finally {
    globalThis.setTimeout = real;
  }
  return scheduled;
};

test('panel: the fetch notice goes away by itself only when every repo succeeded', async () => {
  assert.equal(await fetchAllCountingNoteTimers(), 1);

  fetchFailsFor = '/api';
  try {
    assert.equal(await fetchAllCountingNoteTimers(), 0);
    assert.match(text(), /Fetch failed on 1 of/);
    assert.match(text(), /api: no remote/);
  } finally {
    fetchFailsFor = undefined;
  }
});
