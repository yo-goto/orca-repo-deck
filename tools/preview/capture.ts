import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { chrome, limit, run } from '../brand/chrome.ts';

import { SCENARIOS } from './fixtures.ts';

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'tools/preview/out/capture' },
    styles: { type: 'boolean', default: false },
    width: { type: 'string', default: '380' },
    height: { type: 'string', default: '900' },
    only: { type: 'string' },
  },
});

const page = pathToFileURL(fileURLToPath(new URL('./out/frame.html', import.meta.url))).href;
const { width, height } = values;
const names = values.only === undefined || values.only === '' ? Object.keys(SCENARIOS) : values.only.split(',');
const unknown = names.filter((n) => !(n in SCENARIOS));
if (unknown.length > 0) throw new Error(`unknown scenario: ${unknown.join(', ')}`);
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'panel-preview-'));

const capture = async (name: string, theme: string): Promise<void> => {
  const base = [
    '--headless',
    '--disable-gpu',
    '--no-first-run',
    `--user-data-dir=${profile}`,
    `--window-size=${Math.max(Number(width), 800)},${height}`,
    '--virtual-time-budget=4000',
  ];
  const url = `${page}?s=${name}&theme=${theme}&w=${width}&h=${height}`;
  if (values.styles) {
    const { stdout } = await run(chrome, [...base, '--dump-dom', `${url}&dump`], { ...limit, maxBuffer: 1 << 28 });
    const dumped = /<pre id="dump" hidden="">([\s\S]*?)<\/pre>/.exec(stdout)?.[1];
    if (dumped === undefined) throw new Error(`${name}/${theme}: no style dump`);
    const json = dumped
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&');
    writeFileSync(join(out, `${name}-${theme}.json`), json + '\n');
  } else {
    const png = join(out, `${name}-${theme}.png`);
    await run(chrome, [...base, '--hide-scrollbars', `--screenshot=${png}`, url], limit);
    await run('sips', ['--cropToHeightWidth', height, width, png]);
  }
};

try {
  for (const name of names) for (const theme of ['dark', 'light']) await capture(name, theme);
  console.log(`wrote ${values.styles ? 'styles' : 'screenshots'} to ${out}`);
} finally {
  rmSync(profile, { recursive: true, force: true });
}
