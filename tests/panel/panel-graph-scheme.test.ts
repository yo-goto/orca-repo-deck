import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import { afterAll, beforeAll, beforeEach, test } from 'vitest';

import { GRAPH } from '../../tools/preview/fixtures';

import { mountPanel, type MountedPanel } from './panel-harness';

// Paul Tol's muted set: the indigo of the first lane is lightened on a dark background.
const MUTED_LIGHT_FIRST = '#332288';
const MUTED_DARK_FIRST = '#7b6fe0';
const MUTED_REST = ['#88ccee', '#44aa99', '#117733', '#999933', '#ddcc77', '#cc6677', '#882255', '#aa4499'];
const UNCOMMITTED = '#808080';
const MUTED = [MUTED_LIGHT_FIRST, MUTED_DARK_FIRST, ...MUTED_REST, UNCOMMITTED];
const DEFAULT_ONLY = ['#4e9af1', '#e5604d', '#5cc16a', '#e0a030', '#9b6bd6', '#2bb5a8', '#d65aa0'];

let panel: MountedPanel;
beforeAll(async () => {
  panel = await mountPanel(
    Window,
    'graph',
    { 'repo.graph': () => ({ commits: GRAPH, head: 'c9', hasMore: false }) },
    { graphScheme: 'muted' },
  );
});
beforeEach(async () => {
  await panel.pick('api');
});
afterAll(() => panel.close());

const lanes = (): HTMLElement => panel.document.querySelector<HTMLElement>('.glanes')!;
const nodes = (): Element[] => [...lanes().querySelectorAll('circle.node')];
// The node of the checked-out commit is hollow: its fill is the background and its lane colour is the stroke.
const colourOfNode = (n: Element | undefined): string | null =>
  n?.getAttribute('fill') === 'var(--orca-background)' ? n.getAttribute('stroke') : (n?.getAttribute('fill') ?? null);
const lineColours = (): (string | null)[] =>
  [...lanes().querySelectorAll('path')]
    .map((p) => p.getAttribute('stroke'))
    .filter((c) => c !== 'var(--orca-background)');

test('graph: lines and nodes are drawn in the colours of the selected scheme', () => {
  const colours = [...nodes().map(colourOfNode), ...lineColours()];
  assert.ok(colours.length > 0);
  for (const c of colours) assert.ok(MUTED.includes(c ?? ''), `${c} is not a colour of the muted scheme`);
  for (const c of colours) assert.ok(!DEFAULT_ONLY.includes(c ?? ''), `${c} is a colour of the default scheme`);
});

test("graph: the ring of the opened commit uses the selected scheme's lane colour", async () => {
  await panel.click(panel.document.querySelectorAll('.grow')[2] ?? null);
  const ring = lanes().querySelector('circle.ring.sel');
  assert.ok(MUTED.includes(ring?.getAttribute('stroke') ?? ''));
});

test('graph: the first lane changes its colour with the theme of Orca', async () => {
  const root = panel.document.documentElement;
  const firstLane = (): string | null | undefined =>
    nodes()
      .map(colourOfNode)
      .find((c) => c !== UNCOMMITTED);
  root.classList.remove('light');
  root.classList.add('dark');
  await panel.setShown(true);
  assert.equal(firstLane(), MUTED_DARK_FIRST);
  root.classList.remove('dark');
  root.classList.add('light');
  await panel.setShown(true);
  assert.equal(firstLane(), MUTED_LIGHT_FIRST);
});

test('graph: a scheme changed while the panel was hidden redraws the graph when it is shown again', async () => {
  const lane0 = (): string | null | undefined =>
    nodes()
      .map(colourOfNode)
      .find((c) => c !== UNCOMMITTED);
  await panel.setShown(false);
  panel.settings.graphScheme = 'catppuccin';
  await panel.setShown(true);
  assert.ok(['#1e66f5', '#89b4fa'].includes(lane0() ?? ''), `Catppuccin blue, got ${lane0()}`);
  await panel.setShown(false);
  panel.settings.graphScheme = 'default';
  await panel.setShown(true);
  assert.equal(lane0(), '#4e9af1');
});
