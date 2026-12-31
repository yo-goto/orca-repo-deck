import { attentionOf } from '../core/panel/present';
import { summarize } from '../core/repo/summary';

import { h } from './dom';
import { S, activeRepos, dispatch, t } from './state';

/** `!N`: narrows the Repositories list to the repos that need attention. `undefined` while none does. */
export const attentionButton = (): HTMLElement | undefined => {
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
