import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { CallEntry, CallRecord } from '../../tests/call-log/call-log.ts';
import { checkTrace } from '../../tests/panel/write-refresh-model.ts';

import { readCallEntries } from './call-records.ts';

type Observation = {
  readonly state: { readonly call: { readonly name: string; readonly path: string; readonly outcome: string } };
};
// oxfmt-ignore
type Observed =
  | { readonly ok: true; readonly observations: readonly Observation[] }
  | { readonly ok: false; readonly reason: string };
// oxfmt-ignore
type Result =
  | { readonly type: 'skipped'; readonly entry: CallEntry; readonly reason: string }
  | {
      readonly type: 'agree' | 'disagree';
      readonly entry: CallEntry;
      readonly expected: 0 | 20;
      readonly actual: number | null;
      readonly message: string;
    };

// Replays every recorded test against tools/formal/WriteRefresh.tla with `everystate conform`
// and compares the answer with checkTrace. A disagreement means the TLA+ spec, the converter or the model is wrong.
const [input, outDir] = process.argv.slice(2);
if (input === undefined || outDir === undefined || process.argv.length !== 4) {
  throw new Error('Usage: node tools/testing/trace-conform.ts <calls.jsonl> <out-dir>');
}
if (resolve(outDir) === resolve(input)) throw new Error('Input and output must be different');

const WRITES = new Set([
  'file.stage',
  'file.discard',
  'repo.commit',
  'repo.undoCommit',
  'worktree.remove',
  'repo.switch',
  'file.create',
  'file.trash',
  'repo.fetch',
  'trust.add',
  'trust.revoke',
]);
const READS = new Set(['repo.status', 'repos.list']);
const MAX_PATHS = 10;
const SPEC = resolve(import.meta.dirname, '../formal/WriteRefresh.tla');
// Wider than the cfg the model check uses (6 places): the fetch of all repos has 7 paths in one trace
const CONFIG = resolve(import.meta.dirname, '../formal/WriteRefreshTraces.cfg');
const EVERYSTATE = resolve(import.meta.dirname, '../../node_modules/.bin/everystate');

const entries = readCallEntries(input);

// Paths are renamed per trace (p1, p2, ...): the spec only needs to know which ones are equal.
const toObservations = (requests: readonly CallRecord[]): Observed => {
  const ids = new Map<string, string>();
  const place = (path: string | undefined): string => {
    if (path === undefined) return '*';
    const key = path.replace(/\/+$/, '');
    const known = ids.get(key);
    if (known !== undefined) return known;
    const id = `p${ids.size + 1}`;
    ids.set(key, id);
    if (ids.size > MAX_PATHS) throw new Error(`more than ${MAX_PATHS} paths in one trace`);
    return id;
  };
  const call = (name: string, path: string, outcome: string): Observation => ({
    state: { call: { name, path, outcome } },
  });
  const lines = [call('start', '*', 'none')];
  try {
    for (const { name, path, outcome } of requests) {
      if (WRITES.has(name)) {
        if (path === undefined || outcome === undefined) throw new Error(`${name} has no path or outcome`);
        lines.push(call(name, place(path), outcome));
      } else if (READS.has(name)) {
        lines.push(call(name, place(path), 'none'));
      } else {
        lines.push(call('other', '*', 'none'));
      }
    }
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
  lines.push(call('End', '*', 'none'));
  return { ok: true, observations: lines };
};

mkdirSync(outDir, { recursive: true });
const results: Result[] = [];
for (const [index, entry] of entries.entries()) {
  const verdicts = checkTrace(entry.requests);
  if (verdicts.some((verdict) => verdict.type === 'undetermined')) {
    results.push({ type: 'skipped', entry, reason: 'undetermined' });
    continue;
  }
  const expected: 0 | 20 = verdicts.some((verdict) => verdict.type === 'forbidden') ? 20 : 0;
  const observed = toObservations(entry.requests);
  if (!observed.ok) {
    results.push({ type: 'skipped', entry, reason: observed.reason });
    continue;
  }
  const file = join(outDir, `trace-${String(index).padStart(4, '0')}.jsonl`);
  writeFileSync(file, `${observed.observations.map((line) => JSON.stringify(line)).join('\n')}\n`);
  const run = spawnSync(EVERYSTATE, ['conform', '-config', CONFIG, '-trace', file, SPEC], { encoding: 'utf8' });
  results.push({
    type: run.status === expected ? 'agree' : 'disagree',
    entry,
    expected,
    actual: run.status,
    message: run.stdout + run.stderr,
  });
}

const count = (type: Result['type']): number => results.filter((result) => result.type === type).length;
const conforming = results.filter((r) => r.type === 'agree' && r.expected === 0).length;
const rejecting = results.filter((r) => r.type === 'agree' && r.expected === 20).length;
console.log(
  `Traces: ${results.length}. Agree: ${count('agree')} (conform ${conforming}, rejected ${rejecting}). Disagree: ${count('disagree')}. Skipped: ${count('skipped')}.`,
);
for (const r of results) {
  if (r.type !== 'disagree') continue;
  console.log(
    `\nDISAGREE ${r.entry.file} :: ${r.entry.test} (expected exit ${r.expected}, got ${r.actual})\n${r.message.split('\n').slice(0, 6).join('\n')}`,
  );
}
for (const r of results) {
  if (r.type !== 'skipped') continue;
  console.log(`SKIPPED ${r.entry.file} :: ${r.entry.test} (${r.reason})`);
}
process.exitCode = count('disagree') === 0 ? 0 : 1;
