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

const FRAMES = [
  'sequenceDiagram',
  '  participant A',
  '  participant B',
  '  loop retry',
  '    alt hit',
  '      A->>B: x',
  '    else miss',
  '      B->>A: y',
  '    else gone',
  '      A->>B: z',
  '    end',
  '  end',
  '  opt audit',
  '    A->>B: log',
  '  end',
].join('\n');

test('pele model: gives the lines of a block the types the frame diff reads', () => {
  const model = parse(FRAMES);
  if (model.type !== 'sequence') throw new Error('not a sequence diagram');
  assert.deepEqual(
    model.messages.map(({ id, type, message, from }) => [id, type, from === undefined ? message : '-']),
    [
      ['0', 10, 'retry'],
      ['1', 12, 'hit'],
      ['2', 0, '-'],
      ['3', 13, 'miss'],
      ['4', 0, '-'],
      ['5', 13, 'gone'],
      ['6', 0, '-'],
      ['7', 14, ''],
      ['8', 11, ''],
      ['9', 15, 'audit'],
      ['10', 0, '-'],
      ['11', 16, ''],
    ],
  );
});

test('pele svg: draws the frames in the order they close, the labels of the branches before the one of the frame', () => {
  const { svg } = render(FRAMES, { idPrefix: 'md-diagram-1', links: false, images: false });
  const frames = svg.split('<g class="pele-frame ').slice(1);
  assert.deepEqual(
    frames.map((frame) => frame.slice(0, frame.indexOf('"'))),
    ['pele-frame-alt', 'pele-frame-loop', 'pele-frame-opt'],
  );
  const labels = frames.map((frame) =>
    [...frame.split('<g class="pele-edges"')[0]!.matchAll(/class="pele-frame-label"[^>]*>([^<]*)</g)].map(
      (match) => match[1],
    ),
  );
  assert.deepEqual(labels, [['[miss]', '[gone]', '[hit]'], ['[retry]'], ['[audit]']]);
  // the kind is drawn on a tab, a rect right before its text
  assert.match(frames[0]!, /<rect [^>]*fill="var\(--_s\)"[^>]*\/><text class="pele-frame-kind"/);
});

const OTHER_BLOCKS = [
  'sequenceDiagram',
  '  participant A',
  '  participant B',
  '  par P1',
  '    A->>B: x',
  '  and P2',
  '    B->>A: y',
  '  end',
  '  critical C1',
  '    A->>B: z',
  '  option O1',
  '    B->>A: w',
  '  end',
  '  break stop',
  '    A->>B: q',
  '  end',
  '  rect rgb(0, 0, 255)',
  '    A->>B: r',
  '  end',
  '  autonumber',
  '  activate A',
  '  A->>B: s',
  '  deactivate A',
].join('\n');

test('pele model: gives par, critical and break the types the frame diff reads, and none to rect, autonumber or activation', () => {
  const model = parse(OTHER_BLOCKS);
  if (model.type !== 'sequence') throw new Error('not a sequence diagram');
  const kinds = model.messages.map(({ type, from, to }) => [
    type,
    from === undefined ? '-' : 'from',
    to === undefined ? '-' : 'to',
  ]);
  assert.deepEqual(
    kinds.map(([type]) => type),
    // par, and, end of par, critical, option, end, break, end, rect, rect end, autonumber, activate, deactivate
    [19, 0, 20, 0, 21, 27, 0, 28, 0, 29, 30, 0, 31, 22, 0, 23, 26, 17, 0, 18],
  );
  // an activation names a participant but has no other end
  assert.deepEqual(kinds[17], [17, 'from', '-']);
  assert.deepEqual(kinds[16], [26, '-', '-']);
});

test('pele svg: draws par, critical and break as frames, and rect as none', () => {
  const { svg } = render(OTHER_BLOCKS, { idPrefix: 'md-diagram-1', links: false, images: false });
  assert.deepEqual(
    [...svg.matchAll(/<g class="pele-frame (pele-frame-[a-z]+)"/g)].map((match) => match[1]),
    ['pele-frame-par', 'pele-frame-critical', 'pele-frame-break'],
  );
  // the id of a message counts the lines of the blocks, the rect and the activation
  assert.deepEqual(dataIds(svg, /class="pele-edge pele-message" data-id="([^"]*)"/g), [
    'i1',
    'i3',
    'i6',
    'i8',
    'i11',
    'i14',
    'i18',
  ]);
});

const ER = [
  'erDiagram',
  '  CUSTOMER ||--o{ ORDER : places',
  '  ORDER }|..|| LINE-ITEM : contains',
  '  CUSTOMER {',
  '    string name',
  '    int id PK',
  '  }',
  '  p["Person"] {',
  '    int age',
  '  }',
].join('\n');

test('pele model: has the shape the ER diff reads', () => {
  const model = parse(ER);
  assert.equal(model.type, 'er');
  if (model.type !== 'er') return;
  // `entities` is a Map: `Object.keys` of it is empty
  assert.ok(model.entities instanceof Map);
  assert.deepEqual(
    [...model.entities.entries()].map(([name, { id, alias }]) => [name, id, alias]),
    [
      ['CUSTOMER', 'entity-CUSTOMER-0', ''],
      ['ORDER', 'entity-ORDER-1', ''],
      ['LINE-ITEM', 'entity-LINE-ITEM-2', ''],
      ['p', 'entity-p-3', 'Person'],
    ],
  );
  assert.deepEqual(
    model.entities.get('CUSTOMER')?.attributes.map(({ type, name, keys }) => ({ type, name, keys })),
    [
      { type: 'string', name: 'name', keys: [] },
      { type: 'int', name: 'id', keys: ['PK'] },
    ],
  );
  // `cardA` is the mark at the end of `entityB`, and `cardB` the one at the end of `entityA`
  assert.deepEqual(
    model.relationships.map(({ entityA, roleA, entityB, relSpec }) => ({ entityA, roleA, entityB, relSpec })),
    [
      {
        entityA: 'entity-CUSTOMER-0',
        roleA: 'places',
        entityB: 'entity-ORDER-1',
        relSpec: { cardA: 'ZERO_OR_MORE', relType: 'IDENTIFYING', cardB: 'ONLY_ONE' },
      },
      {
        entityA: 'entity-ORDER-1',
        roleA: 'contains',
        entityB: 'entity-LINE-ITEM-2',
        relSpec: { cardA: 'ONLY_ONE', relType: 'NON_IDENTIFYING', cardB: 'ONE_OR_MORE' },
      },
    ],
  );
});

test('pele svg: numbers the relationships of an ER diagram by their position', () => {
  const { svg } = render(ER, { idPrefix: 'md-diagram-1', links: false, images: false });
  assert.deepEqual(dataIds(svg, /class="pele-node pele-entity" data-id="([^"]*)"/g), [
    'CUSTOMER',
    'ORDER',
    'LINE-ITEM',
    'p',
  ]);
  // the serial numbers of the entities are in the front, and the position of the relationship is the last
  const edges = ['entity-CUSTOMER-0_entity-ORDER-1_0', 'entity-ORDER-1_entity-LINE-ITEM-2_1'].map((id) => `id_${id}`);
  assert.deepEqual(dataIds(svg, /class="pele-edge pele-er-[a-z-]+" data-id="([^"]*)"/g), edges);
  assert.deepEqual(dataIds(svg, /class="pele-edge-label" data-id="([^"]*)"/g), edges);
});

test('pele svg: keeps the position of a relationship when an entity is put before it', () => {
  const { svg } = render(['erDiagram', '  X ||--o{ CUSTOMER : new', ...ER.split('\n').slice(1)].join('\n'), {
    idPrefix: 'md-diagram-1',
    links: false,
    images: false,
  });
  const last = dataIds(svg, /class="pele-edge pele-er-[a-z-]+" data-id="([^"]*)"/g).map(
    (id) => /_(\d+)$/.exec(id)?.[1],
  );
  assert.deepEqual(last, ['0', '1', '2']);
});

test('pele svg: draws an attribute as texts of the same y, in the order of the model', () => {
  const { svg } = render(ER, { idPrefix: 'md-diagram-1', links: false, images: false });
  const group = /<g class="pele-er-attributes"[^>]*>(.*?)<\/g>/.exec(svg)?.[1] ?? '';
  const texts = [...group.matchAll(/<text class="(pele-er-[a-z]+)"[^>]* y="(-?[\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(
    ([, cls = '', y = '', text = '']) => [cls, y, text],
  );
  const rows = texts.reduce<string[][][]>((lines, text) => {
    const last = lines.at(-1);
    if (last === undefined || last[0]?.[1] !== text[1]) return [...lines, [text]];
    return [...lines.slice(0, -1), [...last, text]];
  }, []);
  assert.deepEqual(
    rows.map((row) => row.map(([cls, , text]) => `${cls}:${text}`)),
    [
      ['pele-er-type:string', 'pele-er-name:name'],
      ['pele-er-type:int', 'pele-er-name:id', 'pele-er-keys:PK'],
    ],
  );
});
