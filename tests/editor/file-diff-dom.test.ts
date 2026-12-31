import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, test } from 'vitest';

import { recorded } from '../call-log/record-calls';

const win = new Window();
const g = globalThis as Record<string, unknown>;
for (const k of Object.getOwnPropertyNames(win)) {
  if (k in g) continue;
  try {
    g[k] = (win as unknown as Record<string, unknown>)[k];
  } catch {
    // read-only on globalThis
  }
}
g.window = win;
g.document = win.document;

const candidate = (repoName: string, file = 'src/a.ts') => ({
  repoPath: `/${repoName}`,
  repoName,
  file,
  changeGroup: 'unstaged',
});

let found: readonly ReturnType<typeof candidate>[] | Error = [candidate('one')];
const requests: { name: string; input: unknown }[] = [];
let replace: (text: string) => void = () => undefined;
let highlightMath = false;
let highlightDiagram = false;
let foldBlocks = true;
g.orca = {
  plugin: {
    request: (name: string, input: { path: string; file?: string }) =>
      recorded(name, input, async () => {
        requests.push({ name, input });
        if (found instanceof Error) throw found;
        if (name === 'file.diff.find')
          return {
            candidates: found,
            layout: 'unified',
            splitMinWidth: 800,
            mathHighlight: highlightMath,
            diagramHighlight: highlightDiagram,
            foldInBlock: foldBlocks,
          };
        if (input.file === 'diagram.md')
          return {
            diff: '@@ -1,4 +1,4 @@\n ```mermaid\n flowchart LR\n-A[Start] --> B\n+A[Begin] --> B\n ```',
            truncated: false,
          };
        if (input.file === 'table.md') {
          const table = (edit: boolean): string[] => [
            '| name | value |',
            '| - | - |',
            ...Array.from({ length: 30 }, (_, i) => `| item-${i} | ${edit && i === 15 ? 'changed' : `v${i}`} |`),
          ];
          const [before, after] = [table(false), table(true)];
          return {
            diff: `@@ -1,32 +1,32 @@\n${before.map((l) => `-${l}`).join('\n')}\n${after.map((l) => `+${l}`).join('\n')}`,
            truncated: false,
          };
        }
        if (input.file === 'doc.md') return { diff: '@@ -1 +1 @@\n-Take $x+1$ now\n+Take $x+2$ now', truncated: false };
        return { diff: `@@ -1 +1 @@\n-old\n+from ${input.path}`, truncated: false };
      }),
  },
  document: {
    session: async () => ({
      value: 'text',
      onReplace: (cb: (text: string) => void) => {
        replace = cb;
      },
    }),
  },
};

const settle = () => new Promise((r) => setTimeout(r, 20));
const text = (): string => document.body.textContent ?? '';
const head = (): string => document.body.querySelector('header b')?.textContent ?? '';

await import('../../src/editor/file-diff');
await settle();
afterAll(() => win.happyDOM.close());

test('file diff view: shows the diff of the one matching file', () => {
  assert.equal(head(), 'src/a.ts');
  assert.match(text(), /one · unstaged/);
  assert.deepEqual(requests.at(-1), {
    name: 'file.diff',
    input: { path: '/one', file: 'src/a.ts', changeGroup: 'unstaged' },
  });
});

test('file diff view: says so when no changed file matches', async () => {
  found = [];
  replace('other');
  await settle();
  assert.equal(head(), '');
  assert.match(text(), /No changed file/);
});

test('file diff view: offers every match and shows the picked one', async () => {
  found = [candidate('one'), candidate('two')];
  replace('same');
  await settle();
  const buttons = [...document.body.querySelectorAll<HTMLButtonElement>('.pick button')];
  assert.deepEqual(
    buttons.map((b) => b.textContent),
    ['one · src/a.ts', 'two · src/a.ts'],
  );
  buttons[1]?.click();
  await settle();
  assert.match(text(), /two · unstaged/);
  assert.deepEqual(requests.at(-1)?.input, { path: '/two', file: 'src/a.ts', changeGroup: 'unstaged' });
});

test('file diff view: shows why the lookup failed', async () => {
  found = new Error('boom');
  replace('again');
  await settle();
  assert.match(text(), /boom/);
});

test('file diff view: the reveal button asks to show the matched file in Explorer', async () => {
  found = [candidate('one')];
  replace('reveal');
  await settle();
  document.body.querySelector<HTMLButtonElement>('button.explorer')?.click();
  await settle();
  assert.deepEqual(requests.at(-1), { name: 'explorer.show', input: { repoPath: '/one', file: 'src/a.ts' } });
});

test('file diff view: passes the math highlighting setting on to the rendered diff', async () => {
  const marked = (): (string | null)[] =>
    [...document.body.querySelectorAll('.md-block.after .md-leaf-changed')].map((e) => e.textContent);
  const open = async (): Promise<void> => {
    found = [candidate('one', 'doc.md')];
    replace(`math ${String(highlightMath)}`);
    await settle();
    [...document.body.querySelectorAll('button')].find((b) => b.textContent === 'Rendered')?.click();
  };
  highlightMath = true;
  await open();
  assert.deepEqual(marked(), ['2']);
  highlightMath = false;
  await open();
  assert.deepEqual(marked(), []);
});

test('file diff view: passes the diagram highlighting setting on to the rendered diff', async () => {
  const marked = (): (string | null)[] =>
    [...document.body.querySelectorAll('.md-block.after .md-diagram-add')].map((e) => e.textContent);
  const open = async (): Promise<void> => {
    found = [candidate('one', 'diagram.md')];
    replace(`diagram ${String(highlightDiagram)}`);
    await settle();
    [...document.body.querySelectorAll('button')].find((b) => b.textContent === 'Rendered')?.click();
  };
  highlightDiagram = true;
  await open();
  assert.deepEqual(marked(), ['Begin']);
  highlightDiagram = false;
  await open();
  assert.deepEqual(marked(), []);
});

test('file diff view: passes the fold setting on to the rendered diff', async () => {
  const rows = (): number =>
    document.body.querySelectorAll('.md-block.after tbody tr:not([hidden]):not(.md-fold-row)').length;
  const open = async (): Promise<void> => {
    found = [candidate('one', 'table.md')];
    replace(`fold ${String(foldBlocks)}`);
    await settle();
    [...document.body.querySelectorAll('button')].find((b) => b.textContent === 'Rendered')?.click();
  };
  foldBlocks = true;
  await open();
  const folded = rows();
  foldBlocks = false;
  await open();
  assert.ok(rows() > folded);
});
