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

const HASH = 'a'.repeat(40);
const payload = (revision: unknown): string =>
  JSON.stringify({
    title: 'aaaaaaaaaa',
    file: 'a.ts',
    repoPath: '/repo',
    revision,
    diff: '--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-old\n+new',
  });

const requests: { name: string; input: unknown }[] = [];
let older: unknown = { ok: true, hash: 'b'.repeat(40), file: 'a.ts' };
let replace: (text: string) => void = () => undefined;
g.orca = {
  plugin: {
    request: (name: string, input: unknown) =>
      recorded(name, input, async () => {
        requests.push({ name, input });
        return name === 'file.revision' ? older : { opened: true };
      }),
  },
  document: {
    session: async () => ({
      value: payload({ hash: HASH }),
      readOnly: true,
      onReplace: (cb: (text: string) => void) => {
        replace = cb;
      },
    }),
  },
};

await import('../../src/editor/main');
afterAll(() => win.happyDOM.close());

const settle = () => new Promise((r) => setTimeout(r, 20));
const older$ = () => document.body.querySelector<HTMLButtonElement>('button.older');

test('editor: the older revision button is enabled once an older commit is found, and opens it', async () => {
  await settle();
  assert.equal(older$()?.disabled, false);
  older$()?.click();
  await settle();
  assert.deepEqual(requests.at(-1), {
    name: 'file.diff.open',
    input: {
      path: '/repo',
      engine: 'plugin',
      file: 'a.ts',
      changeGroup: 'unstaged',
      hash: 'b'.repeat(40),
    },
  });
});

test('editor: the older revision button is disabled at the oldest commit', async () => {
  older = { ok: false, reason: 'no-history' };
  replace(payload({ hash: HASH }));
  assert.equal(older$()?.disabled, true, 'disabled while it is not known');
  await settle();
  assert.equal(older$()?.disabled, true);
});

test('editor: a diff that is not of a commit has no older revision button', async () => {
  replace(payload(undefined));
  await settle();
  assert.ok(older$() === null);
});
