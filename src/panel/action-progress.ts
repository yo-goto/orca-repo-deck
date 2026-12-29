import type { ActionOutcome } from '../core/panel/model';
import type { ScanReport } from '../core/repo/scan-change';

import type { ActionProgress } from './dom';
import { S, dispatch, t } from './state';

/** How long a notice that only reports a change stays; one that reports a failure stays until it is clicked. */
export const NOTICE_OK_MS = 8_000;

/** How long a button shows how its action ended. */
const OUTCOME_MS = 1_000;

export const repoKey = (path: string): string => `repo:${path}`;
export const folderKey = (path: string): string => `folder:${path}`;
export const ALL_KEY = 'all';

export const progressOf = (key: string): ActionProgress => (S.busy.has(key) ? 'busy' : (S.finished.get(key) ?? 'idle'));

/** Marks the button of `key` busy while `action` runs, and shows how it ended for a moment. */
export const tracked = async (key: string, action: () => Promise<ActionOutcome>): Promise<ActionOutcome> => {
  dispatch({ type: 'busyStart', key });
  let outcome: ActionOutcome = 'failed';
  try {
    outcome = await action();
  } finally {
    dispatch({ type: 'busyEnd', key, outcome });
    setTimeout(() => {
      dispatch({ type: 'finishedExpired', key, outcome });
    }, OUTCOME_MS);
  }
  return outcome;
};

const reportText = ({ change, unreadable }: ScanReport): string =>
  t('scanReport', {
    parts: [
      change.changed > 0 && t('scanChanged', { n: change.changed }),
      change.added > 0 && t('scanNew', { n: change.added }),
      change.removed > 0 && t('scanGone', { n: change.removed }),
      unreadable > 0 && t('scanUnreadable', { n: unreadable }),
    ]
      .filter((part) => part !== false)
      .join(' · '),
  });

/** Says in the header what a scan changed or could not read; a change alone goes away by itself. */
export const showScanReport = (report: ScanReport): void => {
  const notice = reportText(report);
  dispatch({ type: 'notice', notice });
  if (report.unreadable === 0) {
    setTimeout(() => {
      dispatch({ type: 'noticeExpired', notice });
    }, NOTICE_OK_MS);
  }
};
