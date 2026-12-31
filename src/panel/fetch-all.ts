import { type FetchResult, type RepoStatus } from '../protocol/protocol';

import { fetchReport } from '../core/repo/summary';

import { NOTICE_OK_MS } from './action-progress';
import { pool } from './async';
import { refresh } from './loaders';
import { req } from './rpc';
import { t, S, dispatch, msg, activeRepos } from './state';

/** Concurrent fetches (like the worker's queue) and the limit per repo: the timer starts only when a fetch has started. */
const FETCH_PARALLEL = 3;

const FETCH_TIMEOUT_MS = 130_000;

export const fetchAll = async (): Promise<void> => {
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
