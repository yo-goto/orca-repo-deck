import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { GRAPH_SCHEMES, GRAPH_SCHEME_LABELS, paletteFor } from '../../src/core/graph/palette';

import { GRAPH } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(Window, 'graph', {
    'repo.graph': () => ({ commits: GRAPH, head: 'c9', hasMore: false }),
  });
});
beforeEach(async () => {
  panel.document.documentElement.dataset.theme = 'dark';
  panel.settings.graphScheme = 'default';
  panel.changeSetting('graphScheme');
  await panel.pick('api');
  panel.calls.length = 0;
});
afterAll(() => panel.close());

const settled = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};
const button = (): HTMLElement | null => panel.document.querySelector<HTMLElement>('.gtools .scheme-btn');
const items = (): HTMLElement[] => [...panel.document.querySelectorAll<HTMLElement>('.menu [data-scheme]')];
const item = (scheme: string): HTMLElement | null => items().find((i) => i.dataset.scheme === scheme) ?? null;
const swatches = (el: HTMLElement | null): string[] =>
  [...(el?.querySelectorAll('.swatch') ?? [])].map((s) => s.getAttribute('fill') ?? '');
const firstLaneColour = (): string | null | undefined =>
  panel.document.querySelector('.glanes circle.node:not([fill="var(--orca-background)"])')?.getAttribute('fill');

test('graph scheme menu: lists every scheme with its name and the lane colours of the current theme', async () => {
  await panel.click(button());
  assert.deepEqual(
    items().map((i) => i.dataset.scheme),
    [...GRAPH_SCHEMES],
  );
  for (const scheme of GRAPH_SCHEMES) {
    const el = item(scheme);
    assert.ok(el?.textContent?.includes(GRAPH_SCHEME_LABELS[scheme]) === true);
    const shown = swatches(el);
    assert.ok(shown.length > 0);
    const lanes = paletteFor(scheme, 'dark').lanes;
    assert.deepEqual(
      shown.map((c) => c.toLowerCase()),
      lanes.slice(0, shown.length),
    );
  }
});

test('graph scheme menu: the current scheme is marked as checked', async () => {
  panel.settings.graphScheme = 'muted';
  panel.changeSetting('graphScheme');
  await settled();
  await panel.click(button());
  const checked = items().filter((i) => i.getAttribute('aria-checked') === 'true');
  assert.deepEqual(
    checked.map((i) => i.dataset.scheme),
    ['muted'],
  );
});

test('graph scheme menu: choosing a scheme writes the setting and redraws the graph at once', async () => {
  assert.equal(firstLaneColour(), '#4e9af1');
  await panel.click(button());
  await panel.click(item('vivid'));
  assert.equal(panel.settings.graphScheme, 'vivid');
  assert.deepEqual(
    panel.calls.filter((c) => c.name === 'settings.set').map((c) => c.input),
    [{ key: 'graphScheme', value: 'vivid' }],
  );
  assert.equal(firstLaneColour(), paletteFor('vivid', 'dark').lanes[0]);
  assert.ok(panel.document.querySelector('.menu') === null);
});

test('graph scheme menu: a scheme chosen in the Settings screen redraws the graph while the panel is shown', async () => {
  panel.settings.graphScheme = 'gruvbox';
  panel.changeSetting('graphScheme');
  await settled();
  assert.equal(firstLaneColour(), paletteFor('gruvbox', 'dark').lanes[0]);
});
