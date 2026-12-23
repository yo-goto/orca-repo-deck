import type { OpenOutcome, RevisionOutcome } from '../protocol/protocol';

import type { DiffPayload } from '../core/diff/diff';
import { t } from '../core/i18n/i18n';
import { openOutcomeNotice } from '../core/panel/present';

import type { StepBack } from '../dom/diff';

type Request = <T>(name: string, input: unknown) => Promise<T>;

const failure = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The step to the next older commit of the file, for the diff of a commit that the worker can look up. */
export const stepBack = (request: Request, p: DiffPayload): StepBack | undefined => {
  const { repoPath, revision } = p;
  if (repoPath === undefined || revision === undefined) return undefined;
  const older = request<RevisionOutcome>('file.revision', {
    path: repoPath,
    file: revision.origFile ?? p.file,
    before: revision.hash,
  });
  return {
    available: older.then(
      (r) => r.ok,
      () => false,
    ),
    run: async () => {
      try {
        const r = await older;
        if (!r.ok) return t('diffNoOlderRevision');
        const outcome = await request<OpenOutcome>('file.diff.open', {
          path: repoPath,
          engine: 'plugin',
          file: r.file,
          changeGroup: 'unstaged',
          hash: r.hash,
          ...(r.origFile === undefined ? {} : { origFile: r.origFile }),
        });
        return openOutcomeNotice(outcome, repoPath, t);
      } catch (e) {
        return failure(e);
      }
    },
  };
};
