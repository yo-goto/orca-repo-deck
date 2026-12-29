import type { ReadableRepo, RepoStatus } from '../../protocol/protocol';

export type ScanChange = { readonly added: number; readonly removed: number; readonly changed: number };

/** What the header says after a scan: nothing when no repo moved and every one was read. */
export type ScanReport = { readonly change: ScanChange; readonly unreadable: number };

const SHOWN: readonly (keyof ReadableRepo)[] = [
  'branch',
  'detached',
  'upstream',
  'ahead',
  'behind',
  'staged',
  'unstaged',
  'untracked',
  'conflicts',
  'stash',
];

// What a row of the Repositories pane shows; the subject and time of the last commit are not on it.
const sameStatus = (a: RepoStatus, b: RepoStatus): boolean =>
  a.error !== undefined || b.error !== undefined ? a.error === b.error : SHOWN.every((key) => a[key] === b[key]);

/**
 * `unread` counts the repos whose status could not even be asked for: they keep the row as it was, so the lists do
 * not tell.
 */
export const scanReport = (
  before: readonly RepoStatus[],
  after: readonly RepoStatus[],
  unread: number,
): ScanReport | undefined => {
  const was = new Map(before.map((r) => [r.path, r]));
  const now = new Set(after.map((r) => r.path));
  const change: ScanChange = {
    added: after.filter((r) => !was.has(r.path)).length,
    removed: before.filter((r) => !now.has(r.path)).length,
    changed: after.filter((r) => {
      const prev = was.get(r.path);
      return prev !== undefined && !sameStatus(prev, r);
    }).length,
  };
  // A repo that was unreadable before and still is has been reported; the summary in the header counts it too.
  const newlyUnreadable = after.filter((r) => r.error !== undefined && was.get(r.path)?.error !== r.error).length;
  const unreadable = newlyUnreadable + unread;
  return change.added + change.removed + change.changed + unreadable === 0 ? undefined : { change, unreadable };
};
