// Renders the cover and the icons with headless Chrome, after checking the cover's layout.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { isRecord } from '../record.ts';

import { CANVAS, coverSvg, iconSvg, layoutProblems, pngSize, stampOf, tabIconSvg, withStamp } from './brand.ts';
import type { Size } from './brand.ts';
import { run, chrome, flags, limit, readBoxes } from './chrome.ts';

type Manifest = {
  readonly name: string;
  readonly icon: string;
  readonly coverPath: string;
  readonly tabIcon: string;
};
type Target = { readonly path: string; readonly svg: string; readonly size: Size; readonly checkLayout?: boolean };

const root = (p: string): string => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const field = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined);
const readManifest = (): Manifest => {
  const value: unknown = JSON.parse(readFileSync(root('orca-plugin.json'), 'utf8'));
  const name = field(value, 'name');
  const icon = field(value, 'icon');
  const coverPath = field(field(value, 'cover'), 'path');
  const editors = field(field(value, 'contributes'), 'customEditors');
  const tabIcon = Array.isArray(editors) ? field(editors[0], 'icon') : undefined;
  if (
    typeof name !== 'string' ||
    typeof icon !== 'string' ||
    typeof coverPath !== 'string' ||
    typeof tabIcon !== 'string'
  ) {
    throw new Error('orca-plugin.json: expected name, icon, cover.path and the icon of the first custom editor');
  }
  return { name, icon, coverPath, tabIcon };
};
const manifest = readManifest();
const work = mkdtempSync(join(tmpdir(), 'brand-'));
const targets: readonly Target[] = [
  { path: manifest.coverPath, svg: coverSvg(manifest.name), size: CANVAS, checkLayout: true },
  { path: manifest.icon, svg: iconSvg(), size: { width: 512, height: 512 } },
  { path: manifest.tabIcon, svg: tabIconSvg(), size: { width: 128, height: 128 } },
];

// Chrome has a minimum window size. Small images are centered in it, because sips crops around the center.
const WINDOW_MIN = 800;

const render = async ({ path, svg, size, checkLayout = false }: Target): Promise<{ path: string; png: Buffer }> => {
  const page = join(work, 'page.html');
  const view = { width: Math.max(size.width, WINDOW_MIN), height: Math.max(size.height, WINDOW_MIN) };
  const offset = `left:${(view.width - size.width) / 2}px;top:${(view.height - size.height) / 2}px`;
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block;position:absolute;${offset}}</style>${svg}
<script>
const boxes = [...document.querySelectorAll('[data-box]')].map((el) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { name: el.dataset.box, x, y, width, height };
});
const pre = document.createElement('pre');
pre.id = 'boxes';
pre.hidden = true;
pre.textContent = JSON.stringify(boxes);
document.body.append(pre);
</script>`,
  );
  const base = [...flags(work, view), '--default-background-color=00000000'];
  const url = pathToFileURL(page).href;

  if (checkLayout) {
    const { stdout } = await run(chrome, [...base, '--dump-dom', url], limit);
    const boxes = readBoxes(stdout);
    if (boxes === undefined) throw new Error('could not measure the layout');
    const problems = layoutProblems(boxes, size);
    if (problems.length > 0) throw new Error(`layout: ${problems.join(', ')}`);
  }

  const shot = join(work, 'shot.png');
  await run(chrome, [...base, `--screenshot=${shot}`, url], limit);
  await run('sips', ['--cropToHeightWidth', `${size.height}`, `${size.width}`, shot]);
  const png = readFileSync(shot);
  const actual = pngSize(png);
  if (actual.width !== size.width || actual.height !== size.height) throw new Error(`${path}: wrong size`);
  return { path, png: withStamp(png, stampOf(svg)) };
};

try {
  // Nothing is written unless every image renders.
  const images: { path: string; png: Buffer }[] = [];
  for (const target of targets) images.push(await render(target));
  for (const { path, png } of images) {
    writeFileSync(root(path), png);
    console.log(`wrote ${path}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
