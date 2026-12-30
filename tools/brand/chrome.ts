import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { isRecord } from '../record.ts';

import type { Box, Size } from './brand.ts';

export const run = promisify(execFile);
export const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const limit: { readonly timeout: number; readonly killSignal: NodeJS.Signals } = {
  timeout: 30_000,
  killSignal: 'SIGKILL',
};

export const flags = (work: string, { width, height }: Size): readonly string[] => [
  '--headless',
  '--disable-gpu',
  '--no-first-run',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  `--user-data-dir=${join(work, 'profile')}`,
  `--window-size=${width},${height}`,
];

const isBox = (value: unknown): value is Box =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  typeof value.x === 'number' &&
  typeof value.y === 'number' &&
  typeof value.width === 'number' &&
  typeof value.height === 'number';

// The boxes that a page writes into <pre id="boxes"> after it is drawn; undefined when the page has none.
export const readBoxes = (dumpedDom: string): readonly Box[] | undefined => {
  const text = /<pre id="boxes" hidden="">([\s\S]*?)<\/pre>/.exec(dumpedDom)?.[1];
  if (text === undefined) return undefined;
  const boxes: unknown = JSON.parse(text);
  if (!Array.isArray(boxes) || !boxes.every(isBox)) throw new Error('the layout dump is not a list of boxes');
  return boxes;
};
