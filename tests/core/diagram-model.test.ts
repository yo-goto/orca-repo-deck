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

const SEQUENCE = [
  'sequenceDiagram',
  '  participant A',
  '  actor B as Bob',
  '  A->>B: hi',
  '  Note over A,B: n',
  '  loop L',
  '    B-->>A: yo',
  '  end',
  '  A->>A: self',
].join('\n');

test('pele model: has the shape the sequence diff reads', () => {
  const model = parse(SEQUENCE);
  assert.equal(model.type, 'sequence');
  if (model.type !== 'sequence') return;
  assert.ok(model.actors instanceof Map);
  assert.deepEqual(
    [...model.actors.values()].map(({ name, description, type }) => ({ name, description, type })),
    [
      { name: 'A', description: 'A', type: 'participant' },
      { name: 'B', description: 'Bob', type: 'actor' },
    ],
  );
  const [hi, note, loop, yo, end, self] = model.messages;
  assert.deepEqual(
    { id: hi?.id, from: hi?.from, to: hi?.to, message: hi?.message, type: hi?.type },
    {
      id: '0',
      from: 'A',
      to: 'B',
      message: 'hi',
      type: 0,
    },
  );
  assert.deepEqual([note?.from, note?.to, note?.message, note?.placement], ['A', 'B', 'n', 2]);
  // the frame of a block is an entry of its own, without ends
  assert.deepEqual([loop?.from, loop?.to, end?.from, end?.to], [undefined, undefined, undefined, undefined]);
  assert.deepEqual([yo?.id, yo?.type, self?.id], ['3', 1, '5']);
});

test('pele svg: numbers the messages and notes of a sequence diagram by their position', () => {
  const { svg } = render(SEQUENCE, { idPrefix: 'md-diagram-1', links: false, images: false });
  // `i1` is the note and the loop takes `i2` and `i4`: every entry of the model counts
  assert.deepEqual(dataIds(svg, /class="pele-edge pele-message" data-id="([^"]*)"/g), ['i0', 'i3', 'i5']);
  assert.deepEqual(dataIds(svg, /class="pele-edge-label" data-id="([^"]*)"/g), ['i0', 'i3', 'i5']);
  assert.deepEqual(dataIds(svg, /class="pele-note" data-id="([^"]*)"/g), ['i1']);
});

test('pele svg: draws a participant twice and its lifeline once, all under its id', () => {
  const { svg } = render(SEQUENCE, { idPrefix: 'md-diagram-1', links: false, images: false });
  assert.deepEqual(dataIds(svg, /class="pele-node pele-actor[^"]*" data-id="([^"]*)"/g), ['A', 'B', 'A', 'B']);
  assert.deepEqual(dataIds(svg, /class="pele-lifeline" data-id="([^"]*)"/g), ['A', 'B']);
});
