#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { isRecord } from './record.ts';

const MAPS = ['fileNames', 'fileExtensions', 'folderNames', 'folderNamesExpanded'] as const;

type IconMap = Readonly<Record<string, string>>;
type Theme = {
  readonly file: string;
  readonly folder: string;
  readonly folderOpen: string;
  readonly fileNames: IconMap;
  readonly fileExtensions: IconMap;
  readonly folderNames: IconMap;
  readonly folderNamesExpanded: IconMap;
};

const [dir, out, commitArg] = process.argv.slice(2);
if (dir === undefined || dir === '' || out === undefined || out === '') {
  console.error('usage: node tools/gen-fileicons.ts <material-icons plugin dir> <out.ts> [upstream commit]');
  process.exit(2);
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const fail: (msg: string) => never = (msg) => {
  throw new Error(msg);
};
const object = (value: unknown, what: string): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : fail(`${what} is not an object`);
const text = (value: unknown, what: string): string =>
  typeof value === 'string' ? value : fail(`${what} is not a string`);

const manifest = object(readJson(join(dir, 'orca-plugin.json')), 'orca-plugin.json');
const provenance = join(dirname(dir), '.install-provenance', `${basename(dir)}.json`);
const provenanceCommit = (): string => {
  const entry = object(object(readJson(provenance), provenance).entry, `${provenance} entry`);
  return text(entry.resolvedCommit, `${provenance} entry.resolvedCommit`);
};
const commit = commitArg ?? (existsSync(provenance) ? provenanceCommit() : undefined);
if (commit !== undefined && !/^[0-9a-f]{40}$/.test(commit)) fail(`not a full commit hash: ${commit}`);

const iconName = (ref: string): string =>
  /^icons\/([a-z0-9][a-z0-9_.-]*)\.svg$/.exec(ref)?.[1] ?? fail(`unexpected icon path: ${ref}`);

const loadTheme = (file: string): Theme => {
  const raw = object(readJson(join(dir, 'icons', file)), file);
  if (raw.schemaVersion !== 1) fail(`${file}: unsupported schemaVersion ${String(raw.schemaVersion)}`);
  const icons = object(raw.icons, `${file} icons`);
  const icon = (key: string): string => iconName(text(icons[key], `${file} icons.${key}`));
  const map = (name: (typeof MAPS)[number]): IconMap =>
    Object.fromEntries(
      Object.entries(object(raw[name], `${file} ${name}`)).map(([key, ref]): [string, string] => {
        if (key !== key.toLowerCase()) fail(`${file} ${name}: key is not lowercase: ${key}`);
        return [key, iconName(text(ref, `${file} ${name}.${key}`))];
      }),
    );
  return {
    file: icon('file'),
    folder: icon('folder'),
    folderOpen: icon('folder-open'),
    fileNames: map('fileNames'),
    fileExtensions: map('fileExtensions'),
    folderNames: map('folderNames'),
    folderNamesExpanded: map('folderNamesExpanded'),
  };
};

const UNSAFE: readonly (readonly [RegExp, string])[] = [
  [/<script/i, '<script'],
  [/<foreignObject/i, '<foreignObject'],
  [/\son[a-z]+\s*=/i, 'on* attribute'],
  [/href\s*=\s*(?!["']?#)/i, 'href not starting with #'],
  [/javascript:/i, 'javascript:'],
  [/url\(\s*(?!["']?#)/i, 'url() not starting with #'],
  [/@import/i, '@import'],
];

const loadSvg = (name: string): string => {
  const svg = readFileSync(join(dir, 'icons', `${name}.svg`), 'utf8').trim();
  if (!svg.startsWith('<svg') || !svg.endsWith('</svg>')) fail(`${name}.svg: not a bare <svg> element`);
  for (const [re, what] of UNSAFE) if (re.test(svg)) fail(`${name}.svg: ${what}`);
  return svg;
};

const themes: Readonly<Record<'DARK' | 'LIGHT', Theme>> = {
  DARK: loadTheme('theme.json'),
  LIGHT: loadTheme('theme-light.json'),
};
const names = new Set<string>();
for (const t of Object.values(themes)) {
  names.add(t.file).add(t.folder).add(t.folderOpen);
  for (const map of MAPS) for (const n of Object.values(t[map])) names.add(n);
}
const svgs = Object.fromEntries([...names].map((n) => [n, loadSvg(n)]));

const str = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const key = (k: string): string => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : str(k));

const entry = (k: string, v: string, indent: string): string => {
  const left = `${indent}${key(k)}:`;
  const line = `${left} ${v},`;
  return line.length <= 120 || key(k).length < 5 ? line : `${left}\n${indent}  ${v},`;
};

const obj = (map: IconMap, indent: string): string => {
  const entries = Object.entries(map).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.length === 0) return '{}';
  return `{\n${entries.map(([k, v]) => entry(k, str(v), indent + '  ')).join('\n')}\n${indent}}`;
};

const theme = (t: Theme): string => {
  const lines = [
    `  file: ${str(t.file)},`,
    `  folder: ${str(t.folder)},`,
    `  folderOpen: ${str(t.folderOpen)},`,
    ...MAPS.map((map) => `  ${map}: ${obj(t[map], '  ')},`),
  ];
  return `{\n${lines.join('\n')}\n}`;
};

const source = `${text(manifest.repository, 'orca-plugin.json repository')} ${text(manifest.version, 'orca-plugin.json version')}${commit === undefined ? '' : ` (commit ${commit})`}`;
const generated = `// Generated by gen-fileicons.ts from ${source}. Do not edit.
// Regenerate: node tools/gen-fileicons.ts <material-icons plugin dir> src/core/fileicon/data.ts [upstream commit]
import type { IconTheme } from './fileicon';

export const SVG: Record<string, string> = ${obj(svgs, '')};

${Object.entries(themes)
  .map(([n, t]) => `export const ${n}: IconTheme = ${theme(t)};\n`)
  .join('\n')}`;

writeFileSync(out, generated);
console.log(`${out}: ${names.size} icons, ${Buffer.byteLength(generated)} bytes`);
