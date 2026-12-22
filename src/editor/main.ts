import type { OpenOutcome } from '../protocol/protocol';

import { parsePayload, type DiffPayload } from '../core/diff/diff';
import { t } from '../core/i18n/i18n';
import { openOutcomeNotice } from '../core/panel/present';
import { readThreads } from '../core/pr-threads';

// Read-only editor for the `.gitdiff` files the worker generates: side-by-side diff.
// The file holds JSON { title, file, diff } with `diff` in unified format (full context).
import { DIFF_CSS } from '../dom/diff';
import { renderWithPierre } from '../dom/pierre';
import { tip, TIP_CSS } from '../dom/tooltip';

import { showInExplorer } from './show-in-explorer';
import { stepBack } from './step-back';

declare const orca: {
  plugin: { request: <T>(name: string, input?: unknown) => Promise<T> };
  document?: {
    session: <T>(options?: { merge?: (base: T, outside: T, mine: T) => T }) => Promise<{
      value: T;
      readOnly: boolean;
      onReplace: (cb: (v: T) => void) => void;
    }>;
  };
};

const parse = (text: string): DiffPayload => parsePayload(text) ?? { title: t('diffInvalid'), file: '', diff: '' };

const openFile = (p: DiffPayload) => async (): Promise<string> => {
  if (p.repoPath === undefined) return '';
  const { repoPath } = p;
  try {
    const outcome = await orca.plugin.request<OpenOutcome>('file.open', { repoPath, file: p.file });
    return openOutcomeNotice(outcome, repoPath, t);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
};

const show = (text: string): void => {
  const p = parse(text);
  renderWithPierre(
    root,
    { ...p, threads: readThreads(p.threads) },
    {
      onOpenFile: openFile(p),
      onShowInExplorer: showInExplorer((input) => orca.plugin.request('explorer.show', input), p),
      onStepBack: stepBack(orca.plugin.request, p),
    },
  );
};

const style = document.createElement('style');
style.textContent = DIFF_CSS + TIP_CSS;
document.head.append(style);
const root = document.createElement('div');
document.body.append(root, tip);

if (!orca.document) throw new Error('document API unavailable');
const doc = await orca.document.session<string>({ merge: (_base, outside) => outside });
show(doc.value);
doc.onReplace(show);
