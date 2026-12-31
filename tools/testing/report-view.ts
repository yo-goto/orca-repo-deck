import { idOf, type Row } from './ledger-coverage.ts';
import { JA } from './report-view-ja.ts';
import { MESSAGES, type MessageKey } from './report-view-messages.ts';
import { costResolver, coverInput, fileOf, type CostFile, type KillMatrixReport } from './set-cover-input.ts';
import { setCover } from './set-cover.ts';

// Each source can be absent. An absent source is drawn as missing, never as zero.
export type ViewSource = {
  readonly report: KillMatrixReport | undefined;
  readonly costFiles: readonly CostFile[] | undefined;
  readonly ledger: readonly Row[] | undefined;
};

type Tier = 'protected' | 'kept' | 'candidate' | 'idle' | 'unknown';

type Kills = {
  // Target -> the complete tests that kill it. Incomplete tests are not evidence, so they are left out.
  readonly killers: ReadonlyMap<string, readonly string[]>;
  readonly complete: readonly string[];
  readonly incomplete: readonly string[];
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
  return {
    killers,
    complete: sorted.filter((o) => !incomplete.has(o.test)).map((o) => o.test),
    incomplete: [...incomplete],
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

const panel = (title: Message, note: Message | undefined, body: string): string =>
  `<section>${el('h2', title)}${note === undefined ? '' : el('p', note, ' class="note"')}${body}</section>`;

const W = 760;
const LEFT = 60;
const TOP = 16;
const PLOT_W = W - LEFT - 60;
const PLOT_H = 320;
const GUTTER_X = 24;

const scatter = (source: ViewSource, kills: Kills): string => {
  const costOf = source.costFiles === undefined ? undefined : costResolver(source.costFiles);
  const tiers = tiersOf(source, kills);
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
  return panel(
    msg('scatterTitle'),
    msg('scatterNote'),
    `${banners}<div class="legend">${legend}</div>${svg}` +
      (incomplete === ''
        ? ''
        : `<details>${el('summary', msg('incompleteSummary', kills.incomplete.length))}<ul>${incomplete}</ul></details>`),
  );
};

const tiersNote = (tiers: ReadonlyMap<string, Tier>): string =>
  [...tiers.values()].includes('unknown') ? el('p', msg('tiersNote'), ' class="note"') : '';

const matrix = ({ ledger }: ViewSource, kills: Kills): string => {
  if (ledger === undefined) return panel(msg('matrixTitle'), undefined, missing('ledger', msg('ledgerMissing')));
  const layers = [...new Set(kills.complete.map(layerOf))].sort(byName);
  const CELL = 56;
  const ROW = 14;
  const LABEL = 300;
  const rows = [...ledger].sort((a, b) => byName(a.id, b.id));
  const cells = rows.map((row, i) => {
    const y = 30 + i * ROW;
    const tests = kills.complete.filter(
      (t) => fileOf(t) === `tests/${row.file}` && idOf(t.slice(t.indexOf('#') + 1)) === row.id,
    );
    const label = `<text x="${LABEL - 6}" y="${y + 10}" text-anchor="end">${esc(row.id)}</text>`;
    if (tests.length === 0) {
      return `${label}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" fill="url(#hatch)" data-invariant="${esc(row.id)}" data-missing="test">${el('title', msg('testNotInMatrix', row.id))}</rect>`;
    }
    const own = [...targetsOf(kills, tests)];
    if (own.length === 0) {
      return `${label}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" class="idle-cell" data-invariant="${esc(row.id)}" data-missing="kills">${el('title', msg('noKillsObserved', row.id))}</rect>`;
    }
    return (
      label +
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
    `<svg viewBox="0 0 ${LABEL + CELL * layers.length + 10} ${40 + rows.length * ROW}" role="img" ${label(msg('matrixLabel'))}>` +
    `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#dc2626" stroke-width="2"/></pattern></defs>` +
    `${head}${cells.join('')}</svg>`;
  return panel(msg('matrixTitle'), msg('matrixNote'), svg);
};

const MIN_SIMILARITY = 0.1;

const heatmap = (kills: Kills): string => {
  const files = [...new Set(kills.complete.map(fileOf))].sort((a, b) => byName(layerOf(a) + a, layerOf(b) + b));
  const sets = files.map((file) => ({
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
  const cells = drawn.flatMap((a, i) =>
    drawn.flatMap((b, j) => {
      const shared = [...a.targets].filter((t) => b.targets.has(t)).length;
      const similarity = shared / (a.targets.size + b.targets.size - shared);
      if (i !== j && similarity < MIN_SIMILARITY) return [];
      return [
        `<rect x="${OFFSET + j * CELL}" y="${OFFSET + i * CELL}" width="${CELL}" height="${CELL}" ${i === j ? 'class="diag"' : 'fill="#d97706"'} fill-opacity="${i === j ? 0.9 : similarity.toFixed(2)}" data-a="${esc(a.file)}" data-b="${esc(b.file)}" data-sim="${similarity.toFixed(2)}"><title>${esc(a.file)} × ${esc(b.file)}: ${similarity.toFixed(2)}</title></rect>`,
      ];
    }),
  );
  const size = OFFSET * 2 + drawn.length * CELL;
  const svg = `<svg viewBox="0 0 ${size} ${size}" style="max-width:${size * 2}px" role="img" ${label(msg('heatmapLabel'))}>${cells.join('')}</svg>`;
  const emptyList = empty.map((s) => `<li>${esc(s.file)}</li>`).join('');
  return panel(
    msg('heatmapTitle'),
    msg('heatmapNote', MIN_SIMILARITY),
    svg +
      (emptyList === ''
        ? ''
        : `<details>${el('summary', msg('emptySummary', empty.length))}<ul>${emptyList}</ul></details>`),
  );
};

const DARK_COLORS =
  '--bg:#111827;--fg:#e5e7eb;--muted:#9ca3af;--line:#4b5563;--axis:#9ca3af;--cell-line:#374151;--idle:#374151;--diag:#e5e7eb;--alert:#f87171';

// The page follows the OS unless the theme button has forced a scheme with data-theme.
const STYLE = `:root{color-scheme:light dark;--bg:#fff;--fg:#111827;--muted:#4b5563;--line:#9ca3af;--axis:#888;--cell-line:#d1d5db;--idle:#e5e7eb;--diag:#111827;--alert:#b91c1c}
@media (prefers-color-scheme: dark){:root:not([data-theme=light]){${DARK_COLORS}}}
:root[data-theme=dark]{${DARK_COLORS}}
body{margin:0;padding:24px;font:14px/1.6 system-ui,sans-serif;color:var(--fg);background:var(--bg)}
header{display:flex;justify-content:space-between;align-items:center}h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 4px}
button{font:inherit;padding:2px 12px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg);cursor:pointer}
.note{color:var(--muted);font-size:13px;margin:0 0 8px}.missing{border:1px dashed var(--alert);color:var(--alert);padding:8px 12px;border-radius:6px}
svg{width:100%;height:auto;display:block}svg text{font-size:10px;fill:var(--muted)}svg text.alert{fill:var(--alert)}
.axis{stroke:var(--axis)}.cell{stroke:var(--cell-line)}.idle-cell{fill:var(--idle)}.diag{fill:var(--diag)}
.legend{margin:4px 0}.key{margin-right:12px;font-size:12px}.key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
details{margin-top:8px;font-size:12px}.controls{display:flex;gap:8px}`;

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
].join('');

export const renderReport = (source: ViewSource): string => {
  const kills = source.report === undefined ? undefined : killsOf(source.report);
  const notDrawn = missing('kill-matrix', msg('killMatrixMissing'));
  const body =
    kills === undefined
      ? [msg('scatterTitle'), msg('matrixTitle'), msg('heatmapTitle')]
          .map((title) => panel(title, undefined, notDrawn))
          .join('')
      : scatter(source, kills) + matrix(source, kills) + heatmap(kills);
  const themeButton = `<button id="theme" type="button" ${label(msg('themeLabel'))}>\u263E</button>`;
  const button = `<button id="language" type="button" data-ja="${esc(MESSAGES.language)}">${esc(JA.language)}</button>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">${el('title', msg('title'))}<style>${STYLE}</style></head><body><header>${el('h1', msg('title'))}<div class="controls">${themeButton}${button}</div></header>${el('p', msg('intro'), ' class="note"')}${body}<script>${SCRIPT}</script></body></html>\n`;
};
