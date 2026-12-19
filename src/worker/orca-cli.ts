import { fileURLToPath, pathToFileURL } from 'node:url';

import type { ChangeGroup, OpenOutcome } from '../protocol/protocol';

import { openTabs } from '../core/repo/render';
import { isRecord } from '../core/unknown';

import { findBinary } from './binary';
import { run } from './git';

const ORCA_DIRS = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/Applications/Orca.app/Contents/Resources/bin'];

const orcaBin = (): Promise<string | undefined> => findBinary('orca', ORCA_DIRS);

/** Orca's native diff (tab of the repo's workspace, brought to the front). Null if not available. */
export const nativeDiff = async (
  repoPath: string,
  file: string,
  changeGroup: ChangeGroup,
): Promise<string | undefined> => {
  if (changeGroup === 'untracked' || file.startsWith('-')) return undefined;
  const bin = await orcaBin();
  if (bin === undefined) return undefined;
  const args = ['file', 'diff', '--path', file, '--worktree', `path:${repoPath}`, '--focus', '--json'];
  if (changeGroup === 'staged') args.push('--staged');
  try {
    const { stdout } = await run(bin, args, { timeout: 15_000 });
    const parsed: unknown = JSON.parse(stdout);
    return isRecord(parsed) && isRecord(parsed.result) && parsed.result.opened === true ? 'ok' : undefined;
  } catch {
    return undefined;
  }
};

const orcaJson = async (bin: string, args: string[]): Promise<unknown> => {
  const { stdout } = await run(bin, [...args, '--json'], { timeout: 15_000 });
  return JSON.parse(stdout);
};

const showsFile = (url: string, file: string): boolean => url.startsWith('file:') && fileURLToPath(url) === file;

/**
 * Shows `file` rendered in a browser tab of the workspace: the tab already on it, reloaded (a browser tab
 * does not follow changes of the file), otherwise a new one.
 */
export const renderedTab = async (workspaceId: string, file: string): Promise<OpenOutcome> => {
  const bin = await orcaBin();
  if (bin === undefined) return { opened: false, reason: 'no-orca-cli' };
  const where = ['--worktree', `id:${workspaceId}`];
  const url = pathToFileURL(file).href;
  const listed = await orcaJson(bin, ['tab', 'list', ...where]).catch(() => undefined);
  const tab = openTabs(listed).find((t) => showsFile(t.url, file));
  if (tab) {
    try {
      // Switch first: a tab that was never shown is not loaded and cannot navigate.
      await orcaJson(bin, ['tab', 'switch', '--page', tab.pageId, '--focus', ...where]);
      await orcaJson(bin, ['goto', '--page', tab.pageId, '--url', url, ...where]);
      return { opened: true };
    } catch {
      // Closed since the listing, or unreachable: a new tab below.
    }
  }
  try {
    await orcaJson(bin, ['tab', 'create', '--url', url, '--focus', ...where]);
    return { opened: true };
  } catch {
    return { opened: false, reason: 'render-failed' };
  }
};

export type TerminalRef = { readonly id: string };

/**
 * Folders of the active workspace's terminals, to tell same-named workspaces apart: the ids of
 * `readContext` are the same as in `orca terminal list`, which associates them with a `worktreePath`.
 * Empty list if the CLI is missing or fails (falls back to the declared ambiguity).
 */
export const terminalPaths = async (terminals: TerminalRef[]): Promise<string[]> => {
  if (terminals.length === 0) return [];
  const bin = await orcaBin();
  if (bin === undefined) return [];
  try {
    const { stdout } = await run(bin, ['terminal', 'list', '--json'], {
      timeout: 10_000,
    });
    const parsed: unknown = JSON.parse(stdout);
    const result = isRecord(parsed) ? parsed.result : undefined;
    const all: unknown[] = isRecord(result) && Array.isArray(result.terminals) ? result.terminals : [];
    const ids = new Set(terminals.map((t) => t.id));
    return all.flatMap((t) => {
      if (!isRecord(t) || typeof t.handle !== 'string' || !ids.has(t.handle)) return [];
      return typeof t.worktreePath === 'string' && t.worktreePath ? [t.worktreePath] : [];
    });
  } catch {
    return [];
  }
};
