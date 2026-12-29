import type { CallRecord, Outcome } from '../call-log/call-log';

export type Rule = {
  readonly write: string;
  readonly read: string;
  // The outcomes after which the panel reads again
  readonly readsAfter: readonly Outcome[];
};

const ANY_OUTCOME: readonly Outcome[] = ['ok', 'refused', 'threw'];
const SUCCESS: readonly Outcome[] = ['ok'];

// Derived from the code in src/panel/ (stage.ts, tabs/changes.ts, tabs/commit-box.ts, entry-menu.ts,
// switch.ts, worktree-menu.ts: refreshRepo reads `repo.status`, refresh reads `repos.list`), not from recorded traces.
// worktree.remove also reads after a thrown error: the worktree may be gone although the answer failed.
// repo.fetch (header.ts fetchAll) reads `repos.list` after the whole pool, even when fetches failed.
// trust.revoke (trust-menu.ts) reads `repos.list` after a success. trust.add is sent from two places: the restore form
// (trust-menu.ts) reads after a success only, the trust button (repo-list.ts trustDir) after any outcome; the rule is
// the one both satisfy.
// What stops a write to an untrusted repo is the worker (tests/worker/trust-handlers.test.ts), not the panel's reads.
export const RULES: readonly Rule[] = [
  { write: 'file.stage', read: 'repo.status', readsAfter: ANY_OUTCOME },
  { write: 'file.discard', read: 'repo.status', readsAfter: ANY_OUTCOME },
  { write: 'repo.commit', read: 'repo.status', readsAfter: ANY_OUTCOME },
  { write: 'repo.undoCommit', read: 'repo.status', readsAfter: ANY_OUTCOME },
  { write: 'worktree.remove', read: 'repos.list', readsAfter: ['ok', 'threw'] },
  { write: 'repo.switch', read: 'repos.list', readsAfter: SUCCESS },
  { write: 'file.create', read: 'repos.list', readsAfter: SUCCESS },
  { write: 'file.trash', read: 'repos.list', readsAfter: SUCCESS },
  { write: 'repo.fetch', read: 'repos.list', readsAfter: ANY_OUTCOME },
  { write: 'trust.add', read: 'repos.list', readsAfter: SUCCESS },
  { write: 'trust.revoke', read: 'repos.list', readsAfter: SUCCESS },
];

// oxfmt-ignore
export type Verdict =
  | { readonly type: 'allowed'; readonly write: string; readonly at: number }
  | { readonly type: 'forbidden'; readonly write: string; readonly at: number; readonly expected: string }
  | { readonly type: 'undetermined'; readonly write: string; readonly at: number; readonly expected: string };

const normalize = (path: string): string => path.replace(/\/+$/, '');

// A read without a path (the list of all repos) covers every repository.
export const samePlace = (write: CallRecord, read: CallRecord): boolean =>
  write.path === undefined || read.path === undefined || normalize(write.path) === normalize(read.path);

// An unfinished write (no outcome) is undetermined only when the panel reads after some outcomes and not others.
export const checkTrace = (requests: readonly CallRecord[]): readonly Verdict[] =>
  requests.flatMap((call, at): readonly Verdict[] => {
    const rule = RULES.find((r) => r.write === call.name);
    if (rule === undefined) return [];
    const read = requests.slice(at + 1).some((later) => later.name === rule.read && samePlace(call, later));
    if (read) return [{ type: 'allowed', write: call.name, at }];
    const base = { write: call.name, at, expected: rule.read };
    if (call.outcome !== undefined) {
      return rule.readsAfter.includes(call.outcome)
        ? [{ type: 'forbidden', ...base }]
        : [{ type: 'allowed', write: call.name, at }];
    }
    return [{ type: rule.readsAfter.length === ANY_OUTCOME.length ? 'forbidden' : 'undetermined', ...base }];
  });
