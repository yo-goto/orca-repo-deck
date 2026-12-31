import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, test } from 'vitest';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'changes');
});
afterAll(() => panel.close());

const settings = (panel: MountedPanel) =>
  (panel.orca as { settings: { get: (key: string) => Promise<unknown> } }).settings;

/** Rejections nobody handled while `run` and a few turns after it. */
const unhandledDuring = async (run: () => Promise<void>): Promise<unknown[]> => {
  const seen: unknown[] = [];
  const listener = (reason: unknown): void => {
    seen.push(reason);
  };
  const others = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', listener);
  try {
    await run();
    await new Promise((r) => setTimeout(r, 50));
  } finally {
    process.off('unhandledRejection', listener);
    for (const other of others) process.on('unhandledRejection', other);
  }
  return seen;
};

const showAgain = async (): Promise<void> => {
  await panel.setShown(false);
  await panel.setShown(true);
};

test('panel: a host call refused because the session is gone is not left uncaught', async () => {
  const original = settings(panel).get;
  settings(panel).get = () => Promise.reject(new Error('panel session is no longer available'));
  try {
    const seen = await unhandledDuring(showAgain);
    assert.deepEqual(seen, []);
  } finally {
    settings(panel).get = original;
  }
});

test('panel: any other failure while reading the settings is still reported', async () => {
  const original = settings(panel).get;
  settings(panel).get = () => Promise.reject(new Error('disk on fire'));
  try {
    const seen = await unhandledDuring(showAgain);
    assert.deepEqual(
      seen.map((e) => (e instanceof Error ? e.message : e)),
      ['disk on fire'],
    );
  } finally {
    settings(panel).get = original;
  }
});
