import { isRecord } from '../unknown';

export type OpenApp = {
  readonly name: string;
  /** The application name `open -a` takes. */
  readonly app: string;
  /** A file name that the repository must contain for the app to be offered, and listed first. */
  readonly when?: string;
};

export const PRESET_APPS: readonly OpenApp[] = [
  { name: 'Obsidian', app: 'Obsidian', when: '.obsidian' },
  { name: 'VS Code', app: 'Visual Studio Code' },
];

// `open -a` would read a leading '-' as an option; a marker is a plain name inside the repository.
const text = (v: unknown, valid: (s: string) => boolean): string | undefined =>
  typeof v === 'string' && valid(v) ? v : undefined;

const toApp = (v: unknown): OpenApp | undefined => {
  if (!isRecord(v)) return undefined;
  const name = text(v.name, (s) => s !== '');
  const app = text(v.app, (s) => s !== '' && !s.startsWith('-'));
  if (name === undefined || app === undefined) return undefined;
  if (v.when === undefined) return { name, app };
  const when = text(v.when, (s) => s !== '' && !/[/\\]/.test(s) && s !== '..');
  return when === undefined ? undefined : { name, app, when };
};

/** An empty setting means the presets; broken JSON and invalid entries give no apps rather than a guess. */
export const parseOpenApps = (raw: unknown): readonly OpenApp[] => {
  if (typeof raw !== 'string' || raw.trim() === '') return PRESET_APPS;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.flatMap((v) => toApp(v) ?? []) : [];
  } catch {
    return [];
  }
};

export const appMarkers = (apps: readonly OpenApp[]): readonly string[] => [
  ...new Set(apps.flatMap((a) => (a.when === undefined ? [] : [a.when]))),
];

/** The apps to offer for a repository: those whose marker exists first, then those without a marker. */
export const appsFor = (apps: readonly OpenApp[], present: ReadonlySet<string>): readonly OpenApp[] => [
  ...apps.filter((a) => a.when !== undefined && present.has(a.when)),
  ...apps.filter((a) => a.when === undefined),
];
