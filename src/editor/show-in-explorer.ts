import type { PluginRequests } from 'orca';

import type { DiffPayload } from '../core/diff/diff';
import { t } from '../core/i18n/i18n';

type Show = (input: PluginRequests['explorer.show']['input']) => Promise<unknown>;

/** The action of the header button. The editor cannot tell whether the panel is in sight: the notice says so. */
export const showInExplorer =
  (show: Show, { repoPath, file }: DiffPayload) =>
  async (): Promise<string> => {
    if (repoPath === undefined) return '';
    try {
      await show({ repoPath, file });
      return t('diffShownInExplorer');
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
