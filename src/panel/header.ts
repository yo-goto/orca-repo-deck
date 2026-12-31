import { type FetchResult, type RepoStatus } from '../protocol/protocol';

import { attentionOf, sourceLine, sourceText } from '../core/panel/present';
import { noticeOpen } from '../core/panel/skipped';
import { untrustedShown } from '../core/panel/untrusted';
import { lastSegment } from '../core/repo/repotree';
import { fetchReport, summarize } from '../core/repo/summary';

import { NOTICE_OK_MS, ALL_KEY, progressOf } from './action-progress';
import { pool } from './async';
import { type Child, h, iconBtn, svgIcon } from './dom';
import { refresh, refreshManually } from './loaders';
import { SKIP_KEYS, dismissSkipped, trustBtn } from './repo-list';
import { req } from './rpc';
import { t, S, dispatch, msg, activeRepos, rootName } from './state';
import { restoreTrustButton } from './trust-menu';

/** Concurrent fetches (like the worker's queue) and the limit per repo: the timer starts only when a fetch has started. */
const FETCH_PARALLEL = 3;

const FETCH_TIMEOUT_MS = 130_000;

const fetchAll = async (): Promise<void> => {
  if (S.fetching.size) return;
  const repos = activeRepos();
  const t0 = Date.now();
  const results: FetchResult[] = [];
  dispatch({ type: 'fetchStart', notice: t('fetchRunning') });
  const fetchOne = async (r: RepoStatus): Promise<void> => {
    dispatch({ type: 'fetchRepo', path: r.path, running: true });
    try {
      const o = await req('repo.fetch', { path: r.path }, FETCH_TIMEOUT_MS);
      results.push({ name: r.name, outcome: o });
    } catch (e) {
      results.push({ name: r.name, outcome: { ok: false, error: msg(e) } });
    } finally {
      dispatch({ type: 'fetchRepo', path: r.path, running: false });
    }
  };
  try {
    await pool(repos, FETCH_PARALLEL, fetchOne);
    const report = fetchReport(results, Date.now() - t0, t);
    dispatch({ type: 'fetchDone', notice: report });
    // Everything ok: it goes away by itself; with errors it stays until clicked.
    if (results.every((x) => x.outcome.ok)) {
      setTimeout(() => {
        dispatch({ type: 'noticeExpired', notice: report });
      }, NOTICE_OK_MS);
    }
  } catch (e) {
    dispatch({ type: 'fetchDone', notice: `Fetch: ${msg(e)}` });
  }
  await refresh();
};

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
        h(
          'span',
          { class: 'header-actions' },
          untrustedShown(S) && untrustedButton(),
          attentionButton(),
          iconBtn({
            icon: 'refresh',
            title: t('tipRefresh'),
            onclick: () => void refreshManually(),
            progress: progressOf(ALL_KEY),
          }),
          iconBtn({
            icon: 'download',
            title: t('tipFetch', { root: rootName(), n: activeRepos().length }),
            onclick: () => void fetchAll(),
          }),
        ),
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
