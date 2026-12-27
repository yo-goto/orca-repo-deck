export type Rule = {
  readonly write: string;
  readonly read: string;
  // Whether the panel reads again after a failed write too, or only after a success
  readonly readsAfter: 'any-outcome' | 'success';
};

// Derived from the code in src/panel/ (stage.ts, tabs/changes.ts, tabs/commit-box.ts, entry-menu.ts,
// switch.ts, worktree-menu.ts: refreshRepo reads `repo.status`, refresh reads `repos.list`), not from recorded traces.
// A refused worktree.remove (`ok: false`) returns without reading; an error thrown by the request reads, which this model does not tell apart.
// repo.fetch, trust.add and trust.revoke are not modelled yet.
export const RULES: readonly Rule[] = [
  { write: 'file.stage', read: 'repo.status', readsAfter: 'any-outcome' },
  { write: 'file.discard', read: 'repo.status', readsAfter: 'any-outcome' },
  { write: 'repo.commit', read: 'repo.status', readsAfter: 'any-outcome' },
  { write: 'repo.undoCommit', read: 'repo.status', readsAfter: 'any-outcome' },
  { write: 'worktree.remove', read: 'repos.list', readsAfter: 'success' },
  { write: 'repo.switch', read: 'repos.list', readsAfter: 'success' },
  { write: 'file.create', read: 'repos.list', readsAfter: 'success' },
  { write: 'file.trash', read: 'repos.list', readsAfter: 'success' },
];

// oxfmt-ignore
export type Verdict =
  | { readonly type: 'allowed'; readonly write: string; readonly at: number }
  | { readonly type: 'forbidden'; readonly write: string; readonly at: number; readonly expected: string }
  | { readonly type: 'undetermined'; readonly write: string; readonly at: number; readonly expected: string };

// The outcome is not recorded, so a missing read after a write that the panel
// reads after only on success may be a failed write: it is undetermined, not forbidden.
export const checkTrace = (requests: readonly string[]): readonly Verdict[] =>
  requests.flatMap((name, at): readonly Verdict[] => {
    const rule = RULES.find((r) => r.write === name);
    if (rule === undefined) return [];
    if (requests.slice(at + 1).includes(rule.read)) return [{ type: 'allowed', write: name, at }];
    const type = rule.readsAfter === 'any-outcome' ? 'forbidden' : 'undetermined';
    return [{ type, write: name, at, expected: rule.read }];
  });
