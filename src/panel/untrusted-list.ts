import { untrustedRows, type UntrustedRow } from '../core/panel/untrusted';

import { h } from './dom';
import { S, t } from './state';
import { restoreTrustButton, SCOPE } from './trust-menu';

const worktrees = (row: UntrustedRow): HTMLElement | undefined => {
  const { rule } = row;
  if (rule.scope !== 'repository') return undefined;
  return h(
    'details',
    {},
    h('summary', {}, t('untrustedWorktrees', { n: row.worktrees.length })),
    h(
      'div',
      { class: 'git-paths muted mono' },
      h('div', {}, `${t('untrustedGitDir')}: ${rule.commonDir}`),
      ...row.worktrees.map((path) => h('div', {}, path)),
    ),
  );
};

const viewRow = (row: UntrustedRow): HTMLElement =>
  h(
    'div',
    { class: 'untrusted-row', 'data-key': row.key },
    h(
      'div',
      { class: 'hstack' },
      h(
        'div',
        { class: 'fill' },
        h(
          'div',
          { class: 'hstack wrap' },
          h('b', { class: 'untrusted-name' }, row.name),
          h('span', { class: 'muted' }, t(SCOPE[row.rule.scope])),
        ),
        h('div', { class: 'muted untrusted-path', title: row.path }, row.path),
      ),
      restoreTrustButton(row.path, row.rule),
    ),
    worktrees(row),
  );

const viewBody = (): HTMLElement[] => {
  const { revocations } = S;
  switch (revocations.type) {
    case 'loading':
      return [h('div', { class: 'muted' }, t('loading'))];
    case 'failed':
      return [h('div', { class: 'err-text', role: 'alert' }, revocations.message)];
    case 'ready':
      return untrustedRows(revocations.value).map(viewRow);
  }
};

/** Stands in for the panes while the header button of the Untrusted list is on. */
export const viewUntrustedList = (): HTMLElement =>
  h(
    'div',
    { class: 'panes' },
    h(
      'div',
      { class: 'pane pane-untrusted' },
      h('div', { class: 'pane-head' }, h('span', { class: 'pane-title' }, t('untrustedTitle'))),
      h('div', { class: 'pane-body', 'data-scroll': 'untrusted' }, ...viewBody()),
    ),
  );
