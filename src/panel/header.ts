import { attentionOf, sourceLine, sourceText } from '../core/panel/present';
import { noticeOpen } from '../core/panel/skipped';
import { untrustedShown } from '../core/panel/untrusted';
import { lastSegment } from '../core/repo/repotree';
import { summarize } from '../core/repo/summary';

import { type Child, h, iconBtn, svgIcon } from './dom';
import { SKIP_KEYS, dismissSkipped, trustBtn } from './repo-list';
import { t, S, dispatch, activeRepos, rootName } from './state';
import { restoreTrustButton } from './trust-menu';

const untrustedButton = (): HTMLElement => {
  const { revocations } = S;
  const count = revocations.type === 'ready' ? revocations.value.length : undefined;
  const button = iconBtn({
    icon: 'shieldOff',
    title: count === undefined ? t('tipUntrustedFailed') : t('tipUntrusted', { n: count }),
    onclick: () => dispatch({ type: 'untrustedToggle' }),
    active: S.untrustedOpen,
  });
  button.classList.add('count-btn');
  button.append(h('span', { class: 'cnt' }, count === undefined ? '!' : String(count)));
  return button;
};

const attentionButton = (): HTMLElement | undefined => {
  const attention = attentionOf(summarize(activeRepos()), t);
  if (attention === undefined) return undefined;
  const title = `${attention.title}: ${t('tipAttentionOnly')}`;
  return h(
    'button',
    {
      class: 'btn attn-btn count-btn' + (S.onlyAttention ? ' primary' : ''),
      title,
      'aria-label': title,
      'aria-pressed': String(S.onlyAttention),
      onclick: () => dispatch({ type: 'onlyAttention', on: !S.onlyAttention }),
    },
    `!${attention.n}`,
  );
};

const viewSource = (): HTMLElement => {
  const line = sourceLine(S.source, t);
  return h(
    'div',
    {
      class: `root-source hstack${line.tone === 'warn' ? ' warn' : ''}`,
      title: t('tipRootDir', { root: S.root, source: sourceText(S.source, t) }),
    },
    line.tone === 'warn' && svgIcon('warning', 'root-source-icon'),
    h('span', { class: 'trunc' }, line.text),
  );
};

export const viewHeader = (): Child[] => {
  const skippedOpen = noticeOpen(S);
  return [
    h(
      'div',
      { class: 'root-block' },
      h(
        'div',
        { class: 'hstack between root-head' },
        h('b', { class: 'trunc root-name', title: S.root }, rootName()),
        h('span', { class: 'header-actions' }, untrustedShown(S) && untrustedButton(), attentionButton()),
      ),
      S.root && viewSource(),
    ),
    S.failure !== undefined && h('div', { class: 'notice err' }, S.failure),
    skippedOpen &&
      h(
        'div',
        { class: 'notice warn' },
        h(
          'div',
          { class: 'hstack' },
          h('span', { class: 'fill' }, t('skippedRepos', { n: S.skipped.length })),
          S.root &&
            S.skipped.some((r) => r.reason === 'outside-trusted') &&
            trustBtn(S.root, t('trustFolder', { name: lastSegment(S.root) })),
          iconBtn({ icon: 'close', title: t('tipDismissSkipped'), onclick: dismissSkipped }),
        ),
        ...S.skipped.map((r) =>
          h(
            'div',
            { class: 'hstack' },
            h(
              'span',
              { class: 'skip-text fill', title: r.path },
              `${r.name}: ${t(SKIP_KEYS[r.reason], { detail: r.detail })}`,
            ),
            r.revocation !== undefined && restoreTrustButton(r.path, r.revocation),
            r.reason === 'outside-trusted' && trustBtn(r.path, t('lblTrust')),
          ),
        ),
      ),
    S.notice &&
      h(
        'div',
        {
          class: 'notice warn',
          title: t('tipDismiss'),
          onclick: () => {
            dispatch({ type: 'notice', notice: '' });
          },
        },
        S.notice,
      ),
  ];
};
