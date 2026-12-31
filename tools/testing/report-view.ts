import { idOf, type Row } from './ledger-coverage.ts';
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

const missing = (source: 'kill-matrix' | 'costs' | 'ledger', text: string): string =>
  `<p class="missing" data-missing="${source}">Missing: ${esc(text)}</p>`;

const panel = (title: string, note: string, body: string): string =>
  `<section><h2>${esc(title)}</h2><p class="note">${esc(note)}</p>${body}</section>`;

const KILL_MATRIX_MISSING =
  'The kill matrix could not be read, so this figure cannot be drawn (this does not mean zero).';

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
    return `<line x1="${one(x)}" x2="${one(x)}" y1="${TOP + PLOT_H}" y2="${TOP + PLOT_H + 4}" stroke="#888"/><text x="${one(x)}" y="${TOP + PLOT_H + 16}" text-anchor="middle">${one(maxCost * f)} ms</text>`;
  });
  const svg =
    `<svg viewBox="0 0 ${W} ${TOP + PLOT_H + 44}" role="img" aria-label="Scatter plot of cost and unique kills">` +
    `<line x1="${LEFT}" x2="${LEFT}" y1="${TOP}" y2="${TOP + PLOT_H}" stroke="#888"/>` +
    `<line x1="${LEFT}" x2="${W - 60}" y1="${TOP + PLOT_H}" y2="${TOP + PLOT_H}" stroke="#888"/>` +
    `${[0, 0.25, 0.5, 1].map((f) => `<text x="${LEFT - 6}" y="${one(TOP + PLOT_H - Math.sqrt(f) * PLOT_H + 3)}" text-anchor="end">${Math.round(maxUnique * f)}</text>`).join('')}` +
    `<text x="${GUTTER_X}" y="${TOP + PLOT_H + 30}" text-anchor="middle" fill="#dc2626">no cost</text>` +
    `${xTicks.join('')}${dots}</svg>`;
  const legend = (Object.keys(TIER_COLOR) as readonly Tier[])
    .map((tier) => `<span class="key"><i style="background:${TIER_COLOR[tier]}"></i>${tier}</span>`)
    .join('');
  const banners = [
    source.costFiles === undefined
      ? missing(
          'costs',
          'There is no cost report, so tests cannot be placed on the horizontal axis (they are drawn in the "no cost" column on the left).',
        )
      : '',
    tiersNote(tiers),
  ].join('');
  const incomplete = kills.incomplete.map((test) => `<li data-incomplete="1">${esc(test)}</li>`).join('');
  return panel(
    'Cost × unique kills',
    'Horizontal: an estimate, the time of the file divided equally among its tests. Vertical: the number of mutants only that test kills (both axes use a square-root scale). The bottom right (high cost, no unique kills) is a place to start looking, not evidence that a test can go.',
    `${banners}<div class="legend">${legend}</div>${svg}` +
      (incomplete === ''
        ? ''
        : `<details><summary>${kills.incomplete.length} incomplete tests (left out as evidence of detection)</summary><ul>${incomplete}</ul></details>`),
  );
};

const tiersNote = (tiers: ReadonlyMap<string, Tier>): string =>
  [...tiers.values()].includes('unknown')
    ? '<p class="note">Classifying the colors (protected / kept / candidate) needs the ledger and the cost of every test. Something is missing, so they are shown as unknown.</p>'
    : '';

const matrix = ({ ledger }: ViewSource, kills: Kills): string => {
  if (ledger === undefined)
    return panel(
      'Specification × means of verification',
      '',
      missing('ledger', 'There is no invariant ledger (docs/invariants.md).'),
    );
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
      return `${label}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" fill="url(#hatch)" data-invariant="${esc(row.id)}" data-missing="test"><title>${esc(row.id)}: the test is not in the kill matrix</title></rect>`;
    }
    const own = [...targetsOf(kills, tests)];
    if (own.length === 0) {
      return `${label}<rect x="${LABEL}" y="${y}" width="${CELL * layers.length}" height="${ROW - 2}" fill="#e5e7eb" data-invariant="${esc(row.id)}" data-missing="kills"><title>${esc(row.id)}: no mutant killed by this test was observed</title></rect>`;
    }
    return (
      label +
      layers
        .map((layer, j) => {
          const count = own.filter((target) =>
            (kills.killers.get(target) ?? []).some((t) => layerOf(t) === layer),
          ).length;
          const alpha = own.length === 0 ? 0 : count / own.length;
          return `<rect x="${LABEL + j * CELL}" y="${y}" width="${CELL - 2}" height="${ROW - 2}" fill="#2563eb" fill-opacity="${alpha.toFixed(2)}" stroke="#d1d5db" data-invariant="${esc(row.id)}" data-layer="${esc(layer)}" data-count="${count}"><title>${esc(row.id)} × ${esc(layer)}: ${count} / ${own.length}</title></rect>`;
        })
        .join('')
    );
  });
  const head = layers
    .map((layer, j) => `<text x="${LABEL + j * CELL + CELL / 2}" y="20" text-anchor="middle">${esc(layer)}</text>`)
    .join('');
  const svg =
    `<svg viewBox="0 0 ${LABEL + CELL * layers.length + 10} ${40 + rows.length * ROW}" role="img" aria-label="Matrix of specifications and means of verification">` +
    `<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#dc2626" stroke-width="2"/></pattern></defs>` +
    `${head}${cells.join('')}</svg>`;
  return panel(
    'Specification (ledger invariant) × means of verification (test layer)',
    "A cell shows, among the mutants killed by the invariant's test, the share (shade) and count that tests of that layer also kill. Its own layer is always 100%. The darker another layer is, the more it verifies the same thing by another means. Red stripes: the invariant's test is not in the kill matrix. Gray: the test is there but no mutant killed by it was observed.",
    svg,
  );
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
        `<rect x="${OFFSET + j * CELL}" y="${OFFSET + i * CELL}" width="${CELL}" height="${CELL}" fill="${i === j ? '#111827' : '#d97706'}" fill-opacity="${i === j ? 0.9 : similarity.toFixed(2)}" data-a="${esc(a.file)}" data-b="${esc(b.file)}" data-sim="${similarity.toFixed(2)}"><title>${esc(a.file)} × ${esc(b.file)}: ${similarity.toFixed(2)}</title></rect>`,
      ];
    }),
  );
  const size = OFFSET * 2 + drawn.length * CELL;
  const svg = `<svg viewBox="0 0 ${size} ${size}" style="max-width:${size * 2}px" role="img" aria-label="Heatmap of redundancy between test files">${cells.join('')}</svg>`;
  const emptyList = empty.map((s) => `<li>${esc(s.file)}</li>`).join('');
  return panel(
    'Redundancy (test file × test file)',
    `The darker a cell, the more alike the sets of mutants the two files kill (Jaccard index; blank below ${MIN_SIMILARITY}). Killing the same mutants does not mean verifying the same thing: the files may check different specifications, layers or regressions. This is a place to start looking, not evidence for deletion. Hover a cell for the file names.`,
    svg +
      (emptyList === ''
        ? ''
        : `<details><summary>${empty.length} files with no observed kills (similarity cannot be computed, so they are not drawn)</summary><ul>${emptyList}</ul></details>`),
  );
};

const STYLE = `body{margin:0;padding:24px;font:14px/1.6 system-ui,sans-serif;color:#111827;background:#fff}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:32px 0 4px}
.note{color:#4b5563;font-size:13px;margin:0 0 8px}.missing{border:1px dashed #dc2626;color:#b91c1c;padding:8px 12px;border-radius:6px}
svg{width:100%;height:auto;display:block}svg text{font-size:10px;fill:#4b5563}
.legend{margin:4px 0}.key{margin-right:12px;font-size:12px}.key i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px}
details{margin-top:8px;font-size:12px}`;

export const renderReport = (source: ViewSource): string => {
  const kills = source.report === undefined ? undefined : killsOf(source.report);
  const body =
    kills === undefined
      ? ['Cost × unique kills', 'Specification × means of verification', 'Redundancy']
          .map((title) => panel(title, '', missing('kill-matrix', KILL_MATRIX_MISSING)))
          .join('')
      : scatter(source, kills) + matrix(source, kills) + heatmap(kills);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Verification report</title><style>${STYLE}</style></head><body><h1>Verification report</h1><p class="note">Figures drawn from the kill matrix, the cost report and the invariant ledger. Read the numbers as a place to start looking, not as grounds for deletion.</p>${body}</body></html>\n`;
};
