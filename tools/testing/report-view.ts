import { idOf, type Row } from './ledger-coverage.ts';
import { isBusy } from './machine-load.ts';
import { JA } from './report-view-ja.ts';
import { MESSAGES, type MessageKey } from './report-view-messages.ts';
import {
  costFileResolver,
  costResolver,
  coverInput,
  EXECUTED,
  fileOf,
  type CostFile,
  type KillMatrixReport,
} from './set-cover-input.ts';
import { setCover } from './set-cover.ts';

// Each source can be absent. An absent source is drawn as missing, never as zero.
// Where the data came from. A part that is not known is undefined and drawn as `?`.
export type SourceInfo = {
  readonly matrix: { readonly commit: string | undefined; readonly modifiedAt: string | undefined } | undefined;
  readonly costs:
    | {
        readonly measuredAt: string;
        readonly loadBefore: number | undefined;
        readonly cpus: number | undefined;
      }
    | undefined;
};

export type ViewSource = {
  readonly report: KillMatrixReport | undefined;
  readonly costFiles: readonly CostFile[] | undefined;
  readonly ledger: readonly Row[] | undefined;
  readonly sources: SourceInfo;
};

type Tier = 'protected' | 'kept' | 'candidate' | 'idle' | 'unknown';

type Kills = {
  // Target -> the complete tests that kill it. Incomplete tests are not evidence, so they are left out.
  readonly killers: ReadonlyMap<string, readonly string[]>;
  readonly complete: readonly string[];
  readonly incomplete: readonly string[];
  // Executed mutants that no complete test detects (survived, not covered, timed out, or only incomplete tests detect them).
  readonly uncovered: number;
};

const esc = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const one = (n: number): string => n.toFixed(1);
const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const layerOf = (test: string): string => test.split('/')[1] ?? '';

const killsOf = (report: KillMatrixReport): Kills => {
  const sorted = [...report.killMatrix.observations].sort((a, b) => byName(a.test, b.test));
  const incomplete = new Set(sorted.filter((o) => o.incomplete > 0).map((o) => o.test));
  const killers = new Map(
    Object.entries(report.files)
      .sort(([a], [b]) => byName(a, b))
      .flatMap(([file, { mutants }]) =>
        mutants
          .filter((m) => m.status === 'Killed')
          .map((m): [string, readonly string[]] => [
            `${file}#${m.id}`,
            m.killedBy.filter((test) => !incomplete.has(test)).sort(byName),
          ]),
      )
      .filter(([, tests]) => tests.length > 0),
  );
  const executed = Object.values(report.files).flatMap(({ mutants }) =>
    mutants.filter((m) => EXECUTED.includes(m.status)),
  );
  const detected = executed.filter((m) => m.status === 'Killed' && m.killedBy.some((test) => !incomplete.has(test)));
  return {
    killers,
    complete: sorted.filter((o) => !incomplete.has(o.test)).map((o) => o.test),
    incomplete: [...incomplete],
    uncovered: executed.length - detected.length,
  };
};

const targetsOf = (kills: Kills, tests: readonly string[]): ReadonlySet<string> =>
  new Set([...kills.killers].filter(([, killers]) => killers.some((t) => tests.includes(t))).map(([target]) => target));

const tiersOf = ({ report, costFiles, ledger }: ViewSource, kills: Kills): ReadonlyMap<string, Tier> => {
  if (report === undefined || costFiles === undefined || ledger === undefined) {
    return new Map(kills.complete.map((test) => [test, 'unknown']));
  }
  const cover = setCover(coverInput({ report, costFiles, ledger }).input);
  if (!cover.ok) return new Map(kills.complete.map((test) => [test, 'unknown']));
  const protectedKept = new Set(cover.protectedKept);
  const candidates = new Set(cover.candidates);
  return new Map(
    kills.complete.map((test): [string, Tier] => [
      test,
      protectedKept.has(test)
        ? 'protected'
        : cover.kept.includes(test)
          ? 'kept'
          : candidates.has(test)
            ? 'candidate'
            : 'idle',
    ]),
  );
};

const TIER_COLOR: Readonly<Record<Tier, string>> = {
  protected: '#2563eb',
  kept: '#16a34a',
  candidate: '#d97706',
  idle: '#9ca3af',
  unknown: '#6b7280',
};

type Message = { readonly key: MessageKey; readonly params: readonly (string | number)[] };

const msg = (key: MessageKey, ...params: readonly (string | number)[]): Message => ({ key, params });
const fill = (template: string, params: readonly (string | number)[]): string =>
  template.replace(/\{(\d+)\}/g, (_, index: string) => String(params[Number(index)] ?? ''));
const english = ({ key, params }: Message): string => fill(MESSAGES[key], params);
const japanese = ({ key, params }: Message): string => fill(JA[key], params);

// The text is English. The page script swaps in `data-ja` (and `data-ja-label` for aria-label) when the language button is pressed.
const el = (tag: string, message: Message, attributes = ''): string =>
  `<${tag}${attributes} data-ja="${esc(japanese(message))}">${esc(english(message))}</${tag}>`;
const label = (message: Message): string =>
  `aria-label="${esc(english(message))}" data-ja-label="${esc(japanese(message))}"`;

const missing = (source: 'kill-matrix' | 'costs' | 'ledger', detail: Message): string =>
  `<p class="missing" data-missing="${source}">${el('span', msg('missing'))} ${el('span', detail)}</p>`;

type PanelInput = {
  readonly id: 'scatter' | 'matrix' | 'heatmap';
  readonly title: Message;
  readonly take: Message | undefined;
  readonly note: Message | undefined;
  readonly body: string;
};

// A section: the title, a one-line takeaway, the figures and tables, and how to read the figure (folded).
const panel = ({ id, title, take, note, body }: PanelInput): string =>
  `<section id="${id}">${el('h2', title)}${take === undefined ? '' : el('p', take, ' class="take"')}${body}` +
  (note === undefined
    ? ''
    : `<details class="how">${el('summary', msg('howToRead'))}${el('p', note, ' class="note"')}</details>`) +
  '</section>';

const table = (headers: readonly Message[], rows: readonly string[]): string =>
  rows.length === 0
    ? el('p', msg('noRows'), ' class="note"')
    : `<table><thead><tr>${headers.map((h) => el('th', h)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;

// What to look at first. The caution is next to the title, so a table is not mistaken for a list to delete from.
const lookHere = (title: Message, rows: string): string =>
  `<div class="look">${el('h3', title)}${el('p', msg('startingPoint'), ' class="note"')}${rows}</div>`;

const LOOK_LIMIT = 10;
const PAIR_MIN = 0.5;

const W = 760;
const LEFT = 60;
const TOP = 16;
const PLOT_W = W - LEFT - 60;
const PLOT_H = 320;
const GUTTER_X = 24;

const scatter = (source: ViewSource, kills: Kills, tiers: ReadonlyMap<string, Tier>): string => {
  const costOf = source.costFiles === undefined ? undefined : costResolver(source.costFiles);
  const points = kills.complete.map((test) => ({
    test,
    cost: costOf?.(test),
    tier: tiers.get(test) ?? 'unknown',
    unique: [...kills.killers.values()].filter((killers) => killers.length === 1 && killers[0] === test).length,
  }));
  const maxCost = Math.max(1, ...points.map((p) => p.cost ?? 0));
  const maxUnique = Math.max(1, ...points.map((p) => p.unique));
  const xOf = (cost: number | undefined): number =>
    cost === undefined ? GUTTER_X : LEFT + Math.sqrt(cost / maxCost) * PLOT_W;
  const yOf = (unique: number): number => TOP + PLOT_H - Math.sqrt(unique / maxUnique) * PLOT_H;
  const dots = points
    .map(
      (p) =>
        `<circle cx="${one(xOf(p.cost))}" cy="${one(yOf(p.unique))}" r="3.5" fill="${TIER_COLOR[p.tier]}" fill-opacity="0.55"` +
        `${p.cost === undefined ? ' stroke="#dc2626" stroke-dasharray="2 2"' : ''}` +
        ` data-test="${esc(p.test)}" data-cost="${p.cost === undefined ? 'missing' : one(p.cost)}" data-tier="${p.tier}" data-unique="${p.unique}"><title>${esc(p.test)}</title></circle>`,
    )
    .join('');
  const xTicks = [0, 0.25, 0.5, 1].map((f) => {
    const x = LEFT + Math.sqrt(f) * PLOT_W;
    return `<line x1="${one(x)}" x2="${one(x)}" y1="${TOP + PLOT_H}" y2="${TOP + PLOT_H + 4}" class="axis"/><text x="${one(x)}" y="${TOP + PLOT_H + 16}" text-anchor="middle">${one(maxCost * f)} ms</text>`;
  });
  const svg =
    `<svg viewBox="0 0 ${W} ${TOP + PLOT_H + 44}" role="img" ${label(msg('scatterLabel'))}>` +
    `<line x1="${LEFT}" x2="${LEFT}" y1="${TOP}" y2="${TOP + PLOT_H}" class="axis"/>` +
    `<line x1="${LEFT}" x2="${W - 60}" y1="${TOP + PLOT_H}" y2="${TOP + PLOT_H}" class="axis"/>` +
    `${[0, 0.25, 0.5, 1].map((f) => `<text x="${LEFT - 6}" y="${one(TOP + PLOT_H - Math.sqrt(f) * PLOT_H + 3)}" text-anchor="end">${Math.round(maxUnique * f)}</text>`).join('')}` +
    el('text', msg('noCost'), ` x="${GUTTER_X}" y="${TOP + PLOT_H + 30}" text-anchor="middle" class="alert"`) +
    `${xTicks.join('')}${dots}</svg>`;
  const legend = (Object.keys(TIER_COLOR) as readonly Tier[])
    .map((tier) => `<span class="key"><i style="background:${TIER_COLOR[tier]}"></i>${tier}</span>`)
    .join('');
  const banners = [source.costFiles === undefined ? missing('costs', msg('costsMissing')) : '', tiersNote(tiers)].join(
    '',
  );
  const incomplete = kills.incomplete.map((test) => `<li data-incomplete="1">${esc(test)}</li>`).join('');
  const costFileOf = source.costFiles === undefined ? undefined : costFileResolver(source.costFiles);
  const slowFiles = [...Map.groupBy(points, (p) => fileOf(p.test))]
    .flatMap(([file, filePoints]) => {
      const costFile = filePoints[0] === undefined ? undefined : costFileOf?.(filePoints[0].test);
      const noUniqueTests = filePoints.filter((p) => p.unique === 0);
      return costFile === undefined || noUniqueTests.length === 0
        ? []
        : [{ file, time: costFile.durationMs, tests: filePoints.length, noUniqueTests }];
    })
    .sort((a, b) => b.time - a.time || byName(a.file, b.file))
    .slice(0, LOOK_LIMIT);
  const look =
    source.costFiles === undefined
      ? ''
      : lookHere(
          msg('scatterLook', LOOK_LIMIT),
          table(
            [msg('colFile'), msg('colMs'), msg('colTests'), msg('colNoUnique')],
            slowFiles.map(
              ({ file, time, tests, noUniqueTests }) =>
                `<tr data-look="scatter" data-file="${esc(file)}" data-ms="${one(time)}" data-tests="${tests}" data-no-unique="${noUniqueTests.length}">` +
                `<td><details><summary>${esc(file)}</summary><ul>${noUniqueTests
                  .map(
                    (p) =>
                      `<li data-listed-test="${esc(p.test)}" data-tier="${p.tier}">${esc(p.test.slice(p.test.indexOf('#') + 1))} (${p.tier})</li>`,
                  )
                  .join(
                    '',
                  )}</ul></details></td><td>${one(time)}</td><td>${tests}</td><td>${noUniqueTests.length}</td></tr>`,
            ),
          ) + el('p', msg('fileTimeNote'), ' class="note"'),
        );
  const noUnique = points.filter((p) => p.unique === 0).length;
  return panel({
    id: 'scatter',
    title: msg('scatterTitle'),
    take: msg('scatterTake', noUnique, points.length),
    note: msg('scatterNote'),
    body:
      `${banners}<div class="legend">${legend}</div>${svg}${look}` +
      (incomplete === ''
        ? ''
        : `<details>${el('summary', msg('incompleteSummary', kills.incomplete.length))}<ul>${incomplete}</ul></details>`),
  });
};

const tiersNote = (tiers: ReadonlyMap<string, Tier>): string =>
  [...tiers.values()].includes('unknown') ? el('p', msg('tiersNote'), ' class="note"') : '';

type LedgerState = 'ok' | 'no-test' | 'no-kills';
type LedgerEntry = {
  readonly row: Row;
  readonly state: LedgerState;
  // The mutants detected by the invariant's test
  readonly own: readonly string[];
};

const ledgerEntries = (ledger: readonly Row[], kills: Kills): readonly LedgerEntry[] =>
  [...ledger]
    .sort((a, b) => byName(a.id, b.id))
    .map((row): LedgerEntry => {
      const tests = kills.complete.filter(
        (t) => fileOf(t) === `tests/${row.file}` && idOf(t.slice(t.indexOf('#') + 1)) === row.id,
      );
      const own = [...targetsOf(kills, tests)];
      return { row, own, state: tests.length === 0 ? 'no-test' : own.length === 0 ? 'no-kills' : 'ok' };
    });

const matrix = ({ ledger }: ViewSource, kills: Kills): string => {
  if (ledger === undefined) {
    return panel({
      id: 'matrix',
      title: msg('matrixTitle'),
      take: undefined,
      note: undefined,
      body: missing('ledger', msg('ledgerMissing')),
    });
  }
  const layers = [...new Set(kills.complete.map(layerOf))].sort(byName);
  const CELL = 56;
  const ROW = 14;
  const LABEL = 300;
  const entries = ledgerEntries(ledger, kills);
  const cells = entries.map(({ row, own, state }, i) => {
    const y = 30 + i * ROW;
    const name = `<text x="${LABEL - 6}" y="${y + 10}" text-anchor="end">${esc(row.id)}</text>`;
    if (state === 'no-test') {
      return `${name}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" fill="url(#hatch)" data-invariant="${esc(row.id)}" data-missing="test">${el('title', msg('testNotInMatrix', row.id))}</rect>`;
    }
    if (state === 'no-kills') {
      return `${name}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" class="idle-cell" data-invariant="${esc(row.id)}" data-missing="kills">${el('title', msg('noKillsObserved', row.id))}</rect>`;
    }
    return (
      name +
      layers
        .map((layer, j) => {
          const count = own.filter((target) =>
            (kills.killers.get(target) ?? []).some((t) => layerOf(t) === layer),
          ).length;
          const alpha = own.length === 0 ? 0 : count / own.length;
          return `<rect x="${LABEL + j * CELL}" y="${y}" width="${CELL - 2}" height="${ROW - 2}" class="cell" fill="#2563eb" fill-opacity="${alpha.toFixed(2)}" data-invariant="${esc(row.id)}" data-layer="${esc(layer)}" data-count="${count}"><title>${esc(row.id)} × ${esc(layer)}: ${count} / ${own.length}</title></rect>`;
        })
        .join('')
    );
  });
  const head = layers
    .map((layer, j) => `<text x="${LABEL + j * CELL + CELL / 2}" y="20" text-anchor="middle">${esc(layer)}</text>`)
    .join('');
  const svg =
    `<svg viewBox="0 0 ${LABEL + CELL * layers.length + 10} ${40 + entries.length * ROW}" role="img" ${label(msg('matrixLabel'))}>` +
    `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#dc2626" stroke-width="2"/></pattern></defs>` +
    `${head}${cells.join('')}</svg>`;
  const gaps = entries.filter((e) => e.state !== 'ok');
  const noTest = gaps.filter((e) => e.state === 'no-test').length;
  const gapTable = lookHere(
    msg('matrixLook'),
    table(
      [msg('colInvariant'), msg('colState')],
      gaps.map(
        ({ row, state }) =>
          `<tr data-look="matrix" data-invariant="${esc(row.id)}" data-state="${state}"><td>${esc(row.id)}</td>${el('td', msg(state === 'no-test' ? 'stateNoTest' : 'stateNoKills'))}</tr>`,
      ),
    ),
  );
  const views =
    `<div class="views">${el('button', msg('viewGaps', gaps.length), ' id="view-gaps" type="button" aria-pressed="true"')}` +
    `${el('button', msg('viewAll', entries.length), ' id="view-all" type="button" aria-pressed="false"')}</div>`;
  return panel({
    id: 'matrix',
    title: msg('matrixTitle'),
    take: msg('matrixTake', gaps.length, entries.length, noTest, gaps.length - noTest),
    note: msg('matrixNote'),
    body: `${views}<div id="matrix-gaps">${gapTable}</div><div id="matrix-all" hidden>${svg}</div>`,
  });
};

const MIN_SIMILARITY = 0.1;

type FileSet = { readonly file: string; readonly targets: ReadonlySet<string> };

const similarityOf = (a: FileSet, b: FileSet): number => {
  const shared = [...a.targets].filter((t) => b.targets.has(t)).length;
  return shared / (a.targets.size + b.targets.size - shared);
};

const heatmap = (kills: Kills): string => {
  const files = [...new Set(kills.complete.map(fileOf))].sort((a, b) => byName(layerOf(a) + a, layerOf(b) + b));
  const sets: readonly FileSet[] = files.map((file) => ({
    file,
    targets: targetsOf(
      kills,
      kills.complete.filter((t) => fileOf(t) === file),
    ),
  }));
  const drawn = sets.filter((s) => s.targets.size > 0);
  const empty = sets.filter((s) => s.targets.size === 0);
  const CELL = 6;
  const OFFSET = 4;
  const MARGIN = 64;
  const cells = drawn.flatMap((a, i) =>
    drawn.flatMap((b, j) => {
      const similarity = similarityOf(a, b);
      if (i !== j && similarity < MIN_SIMILARITY) return [];
      return [
        `<rect x="${MARGIN + j * CELL}" y="${OFFSET + i * CELL}" width="${CELL}" height="${CELL}" ${i === j ? 'class="diag"' : 'fill="#d97706"'} fill-opacity="${i === j ? 0.9 : similarity.toFixed(2)}" data-a="${esc(a.file)}" data-b="${esc(b.file)}" data-sim="${similarity.toFixed(2)}"><title>${esc(a.file)} × ${esc(b.file)}: ${similarity.toFixed(2)}</title></rect>`,
      ];
    }),
  );
  // Files are sorted by layer, so each layer is a block. Name the blocks and draw the borders between them.
  const blocks = [
    ...Map.groupBy(
      drawn.map((s, i) => ({ layer: layerOf(s.file), i })),
      (e) => e.layer,
    ),
  ].map(([layer, entries]) => ({ layer, first: entries[0]?.i ?? 0, last: entries.at(-1)?.i ?? 0 }));
  const extent = drawn.length * CELL;
  const borders = blocks
    .slice(1)
    .map(
      ({ first }) =>
        `<line x1="${MARGIN}" x2="${MARGIN + extent}" y1="${OFFSET + first * CELL}" y2="${OFFSET + first * CELL}" class="axis"/>` +
        `<line x1="${MARGIN + first * CELL}" x2="${MARGIN + first * CELL}" y1="${OFFSET}" y2="${OFFSET + extent}" class="axis"/>`,
    )
    .join('');
  const NAME_MIN_FILES = 3;
  const names = blocks
    .filter(({ first, last }) => last - first + 1 >= NAME_MIN_FILES)
    .map(
      ({ layer, first, last }) =>
        `<text x="${MARGIN - 4}" y="${one(OFFSET + ((first + last + 1) / 2) * CELL + 3)}" text-anchor="end">${esc(layer)}</text>`,
    )
    .join('');
  const width = MARGIN + extent + OFFSET;
  const svg = `<svg viewBox="0 0 ${width} ${OFFSET * 2 + extent}" role="img" ${label(msg('heatmapLabel'))}>${names}${cells.join('')}${borders}</svg>`;
  const emptyList = empty.map((s) => `<li>${esc(s.file)}</li>`).join('');
  const layerList = `<p class="note">${el('span', msg('layersLabel'))} ${blocks
    .map(
      ({ layer, first, last }) =>
        `<span data-block="${esc(layer)}" data-files="${last - first + 1}">${esc(layer)} ${last - first + 1}</span>`,
    )
    .join(', ')}</p>`;
  const pairs = drawn
    .flatMap((a, i) => drawn.slice(i + 1).map((b) => ({ a: a.file, b: b.file, similarity: similarityOf(a, b) })))
    .filter((pair) => pair.similarity >= PAIR_MIN)
    .sort((x, y) => y.similarity - x.similarity || byName(x.a, y.a) || byName(x.b, y.b));
  const look = lookHere(
    msg('heatmapLook', LOOK_LIMIT),
    table(
      [msg('colFileA'), msg('colFileB'), msg('colSimilarity')],
      pairs
        .slice(0, LOOK_LIMIT)
        .map(
          (pair) =>
            `<tr data-look="heatmap" data-a="${esc(pair.a)}" data-b="${esc(pair.b)}" data-sim="${pair.similarity.toFixed(2)}"><td>${esc(pair.a)}</td><td>${esc(pair.b)}</td><td>${pair.similarity.toFixed(2)}</td></tr>`,
        ),
    ),
  );
  return panel({
    id: 'heatmap',
    title: msg('heatmapTitle'),
    take: msg('heatmapTake', pairs.length, PAIR_MIN),
    note: msg('heatmapNote', MIN_SIMILARITY),
    body:
      svg +
      layerList +
      look +
      (emptyList === ''
        ? ''
        : `<details>${el('summary', msg('emptySummary', empty.length))}<ul>${emptyList}</ul></details>`),
  });
};

type Stat = { readonly id: string; readonly label: MessageKey; readonly value: string | undefined };

const sourcesLine = ({ matrix, costs }: SourceInfo): string => {
  const unknown = (value: string | number | undefined): string | number => value ?? '?';
  const matrixText =
    matrix === undefined
      ? msg('sourceMatrixMissing')
      : msg('sourceMatrix', unknown(matrix.commit), unknown(matrix.modifiedAt));
  const costsText =
    costs === undefined
      ? msg('sourceCostsMissing')
      : msg('sourceCosts', costs.measuredAt, unknown(costs.loadBefore), unknown(costs.cpus));
  const busy =
    costs?.loadBefore !== undefined && costs.cpus !== undefined && isBusy(costs.loadBefore, costs.cpus)
      ? el('span', msg('busyWarning'), ' class="busy" data-busy')
      : '';
  return `<p class="sources note" data-sources>${el('span', matrixText, ' data-source="matrix"')} · ${el('span', costsText, ' data-source="costs"')} ${busy}</p>`;
};

// A count that cannot be known is shown as missing, never as zero.
const summary = (
  source: ViewSource,
  kills: Kills | undefined,
  tiers: ReadonlyMap<string, Tier> | undefined,
): string => {
  const tierCounts =
    tiers === undefined || [...tiers.values()].includes('unknown')
      ? undefined
      : (['protected', 'kept', 'candidate'] as const).map(
          (tier) => [...tiers.values()].filter((t) => t === tier).length,
        );
  const gaps =
    source.ledger === undefined || kills === undefined
      ? undefined
      : ledgerEntries(source.ledger, kills).filter((e) => e.state !== 'ok').length;
  const stats: readonly Stat[] = [
    { id: 'tests', label: 'statTests', value: kills?.complete.length.toString() },
    { id: 'incomplete', label: 'statIncomplete', value: kills?.incomplete.length.toString() },
    { id: 'tiers', label: 'statTiers', value: tierCounts?.join('/') },
    { id: 'uncovered', label: 'statUncovered', value: kills?.uncovered.toString() },
    { id: 'gaps', label: 'statGaps', value: gaps?.toString() },
  ];
  const cards = stats.map(({ id, label: key, value }) =>
    value === undefined
      ? `<div class="stat" data-stat-missing="${id}"><b>–</b>${el('span', msg(key))}</div>`
      : `<div class="stat" data-stat="${id}" data-value="${esc(value)}"><b>${esc(value.replaceAll('/', ' / '))}</b>${el('span', msg(key))}</div>`,
  );
  return `<section id="summary">${el('h2', msg('summaryTitle'))}<div class="stats">${cards.join('')}</div></section>`;
};

const DARK_COLORS =
  '--bg:#111827;--fg:#e5e7eb;--muted:#9ca3af;--line:#4b5563;--axis:#9ca3af;--cell-line:#374151;--idle:#374151;--diag:#e5e7eb;--alert:#f87171;--card:#1f2937';

// The page follows the OS unless the theme button has forced a scheme with data-theme.
const STYLE = `:root{color-scheme:light dark;--bg:#fff;--fg:#111827;--muted:#4b5563;--line:#9ca3af;--axis:#888;--cell-line:#d1d5db;--idle:#e5e7eb;--diag:#111827;--alert:#b91c1c;--card:#f9fafb}
@media (prefers-color-scheme: dark){:root:not([data-theme=light]){${DARK_COLORS}}}
:root[data-theme=dark]{${DARK_COLORS}}
body{margin:0;font:14px/1.6 system-ui,sans-serif;color:var(--fg);background:var(--bg)}
.bar{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:20px;flex-wrap:wrap;padding:8px 24px;background:var(--card);border-bottom:1px solid var(--cell-line)}
.bar h1{font-size:16px;margin:0}.bar nav{display:flex;gap:16px;flex:1;flex-wrap:wrap}.bar a{color:var(--fg);text-decoration:underline;text-underline-offset:3px}
main{max-width:960px;margin:0 auto;padding:8px 24px 48px}
section{scroll-margin-top:56px;margin-top:28px}h2{font-size:17px;margin:0 0 2px}h3{font-size:14px;margin:0}
button{font:inherit;padding:2px 12px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);cursor:pointer}
button[aria-pressed=true]{background:var(--fg);color:var(--bg)}
.take{margin:0 0 10px;font-size:15px}.note{color:var(--muted);font-size:13px;margin:0 0 8px}.busy{color:var(--alert);font-weight:600}.missing{border:1px dashed var(--alert);color:var(--alert);padding:8px 12px;border-radius:6px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:8px}
.stat{background:var(--card);border:1px solid var(--cell-line);border-radius:8px;padding:8px 12px}.stat b{display:block;font-size:22px;line-height:1.3}.stat span{color:var(--muted);font-size:12px}
.stat[data-stat-missing] b{color:var(--alert)}
svg{width:100%;max-width:760px;height:auto;display:block}svg text{font-size:10px;fill:var(--muted)}svg text.alert{fill:var(--alert)}
.axis{stroke:var(--axis)}.cell{stroke:var(--cell-line)}.idle-cell{fill:var(--idle)}.diag{fill:var(--diag)}
.legend{margin:4px 0}.key{margin-right:12px;font-size:12px}.key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
.look{margin-top:16px}.views{display:flex;gap:8px;margin:6px 0 10px}
table{border-collapse:collapse;width:100%;font-size:12px;margin-top:4px}th,td{border-bottom:1px solid var(--cell-line);padding:3px 8px;text-align:left;word-break:break-all}th{color:var(--muted);font-weight:600}td:last-child{white-space:nowrap;word-break:normal}td{vertical-align:top}
details{margin-top:8px;font-size:12px}details.how{margin-top:12px}summary{cursor:pointer}.controls{display:flex;gap:8px}`;

const SCRIPT = [
  "const nodes=[...document.querySelectorAll('[data-ja],[data-ja-label]')];",
  'for(const n of nodes){',
  'if(n.dataset.ja!==undefined)n.dataset.en=n.textContent;',
  "if(n.dataset.jaLabel!==undefined)n.dataset.enLabel=n.getAttribute('aria-label')}",
  'let ja=false;',
  "let dark=typeof matchMedia==='function'&&matchMedia('(prefers-color-scheme: dark)').matches;",
  "const theme=document.getElementById('theme');",
  "const paint=()=>{theme.textContent=dark?'\u2600':'\u263E'};paint();",
  "theme.onclick=()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';paint()};",
  "document.getElementById('language').onclick=()=>{ja=!ja;document.documentElement.lang=ja?'ja':'en';",
  'for(const n of nodes){',
  'if(n.dataset.ja!==undefined)n.textContent=ja?n.dataset.ja:n.dataset.en;',
  "if(n.dataset.jaLabel!==undefined)n.setAttribute('aria-label',ja?n.dataset.jaLabel:n.dataset.enLabel)}};",
  "const gaps=document.getElementById('matrix-gaps');",
  "if(gaps){const all=document.getElementById('matrix-all'),bg=document.getElementById('view-gaps'),ba=document.getElementById('view-all');",
  "const view=(showAll)=>{gaps.hidden=showAll;all.hidden=!showAll;bg.setAttribute('aria-pressed',String(!showAll));ba.setAttribute('aria-pressed',String(showAll))};",
  'bg.onclick=()=>view(false);ba.onclick=()=>view(true)}',
].join('');

export const renderReport = (source: ViewSource): string => {
  const kills = source.report === undefined ? undefined : killsOf(source.report);
  const tiers = kills === undefined ? undefined : tiersOf(source, kills);
  const notDrawn = missing('kill-matrix', msg('killMatrixMissing'));
  const body =
    kills === undefined || tiers === undefined
      ? (
          [
            ['scatter', msg('scatterTitle')],
            ['matrix', msg('matrixTitle')],
            ['heatmap', msg('heatmapTitle')],
          ] as const
        )
          .map(([id, title]) => panel({ id, title, take: undefined, note: undefined, body: notDrawn }))
          .join('')
      : scatter(source, kills, tiers) + matrix(source, kills) + heatmap(kills);
  const nav = (
    [
      ['summary', msg('navSummary')],
      ['scatter', msg('scatterTitle')],
      ['matrix', msg('navMatrix')],
      ['heatmap', msg('navHeatmap')],
    ] as const
  )
    .map(([id, title]) => el('a', title, ` href="#${id}"`))
    .join('');
  const themeButton = `<button id="theme" type="button" ${label(msg('themeLabel'))}>\u263E</button>`;
  const button = `<button id="language" type="button" data-ja="${esc(MESSAGES.language)}">${esc(JA.language)}</button>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${el('title', msg('title'))}<style>${STYLE}</style></head><body><header class="bar">${el('h1', msg('title'))}<nav>${nav}</nav><div class="controls">${themeButton}${button}</div></header><main>${el('p', msg('intro'), ' class="note"')}${sourcesLine(source.sources)}${summary(source, kills, tiers)}${body}</main><script>${SCRIPT}</script></body></html>\n`;
};
