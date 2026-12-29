import assert from 'node:assert/strict';
import { parse, render } from 'pele';
import { test } from 'vitest';

const FLOWCHART = ['flowchart LR', '  A[Start] -->|go| B{Check}', '  B --> C(Done)'].join('\n');

const dataIds = (svg: string, selector: RegExp): string[] => [...svg.matchAll(selector)].map((match) => match[1] ?? '');

test('pele model: has the shape the diagram diff reads', () => {
  const model = parse(FLOWCHART);
  assert.equal(model.type, 'flowchart');
  if (model.type !== 'flowchart') return;
  assert.ok(model.nodes instanceof Map);
  assert.deepEqual(
    [...model.nodes.values()].map(({ id, text, type }) => ({ id, text, type })),
    [
      { id: 'A', text: 'Start', type: 'square' },
      { id: 'B', text: 'Check', type: 'diamond' },
      { id: 'C', text: 'Done', type: 'round' },
    ],
  );
  assert.deepEqual(
    model.edges.map(({ id, start, end, text, type }) => ({ id, start, end, text, type })),
    [
      { id: 'L_A_B_0', start: 'A', end: 'B', text: 'go', type: 'arrow_point' },
      { id: 'L_B_C_0', start: 'B', end: 'C', text: '', type: 'arrow_point' },
    ],
  );
});

test('pele svg: data-id matches the model ids of a flowchart', () => {
  const { svg } = render(FLOWCHART, { idPrefix: 'md-diagram-1', links: false, images: false });
  assert.deepEqual(dataIds(svg, /class="pele-node[^"]*" data-id="([^"]*)"/g), ['A', 'B', 'C']);
  assert.deepEqual(dataIds(svg, /class="pele-edge[ "][^>]*data-id="([^"]*)"/g), ['L_A_B_0', 'L_B_C_0']);
  // an edge without a label draws no label element
  assert.deepEqual(dataIds(svg, /class="pele-edge-label" data-id="([^"]*)"/g), ['L_A_B_0']);
});
