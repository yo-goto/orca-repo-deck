import type { Revocation } from '../../protocol/trust';

import type { Remote } from '../remote';
import { lastSegment } from '../repo/repotree';

export type UntrustedRow = {
  readonly key: string;
  readonly name: string;
  readonly path: string;
  readonly rule: Revocation;
  /** The worktrees stored with an All worktrees rule. */
  readonly worktrees: readonly string[];
};

export const untrustedRows = (rules: readonly Revocation[]): readonly UntrustedRow[] =>
  rules.map((rule) => ({
    key: `${rule.scope}:${rule.path}`,
    name: lastSegment(rule.path),
    path: rule.path,
    rule,
    worktrees: rule.worktrees ?? [],
  }));

/** The header button is there while a rule exists, or while the rules cannot be read (the list says why). */
type RevocationsState = { readonly revocations: Remote<readonly Revocation[]> };

export const untrustedShown = ({ revocations }: RevocationsState): boolean =>
  revocations.type === 'failed' || (revocations.type === 'ready' && revocations.value.length > 0);
