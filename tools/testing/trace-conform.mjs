import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { checkTrace } from '../../tests/panel/write-refresh-model.ts';

// Replays every recorded test against tools/formal/WriteRefresh.tla with `everystate conform`
// and compares the answer with checkTrace. A disagreement means the TLA+ spec, the converter or the model is wrong.
const [input, outDir] = process.argv.slice(2);
if (input === undefined || outDir === undefined || process.argv.length !== 4) {
  throw new Error('Usage: node tools/testing/trace-conform.mjs <calls.jsonl> <out-dir>');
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

const entries = readFileSync(input, 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line));

// Paths are renamed per trace (p1, p2, ...): the spec only needs to know which ones are equal.
const toObservations = (requests) => {
  const ids = new Map();
  const place = (path) => {
    if (path === undefined) return '*';
    const key = path.replace(/\/+$/, '');
    if (!ids.has(key)) ids.set(key, `p${ids.size + 1}`);
    if (ids.size > MAX_PATHS) throw new Error(`more than ${MAX_PATHS} paths in one trace`);
    return ids.get(key);
  };
  const call = (name, path, outcome) => ({ state: { call: { name, path, outcome } } });
  const lines = [call('start', '*', 'none')];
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
  lines.push(call('End', '*', 'none'));
  return lines;
};

mkdirSync(outDir, { recursive: true });
const results = [];
for (const [index, entry] of entries.entries()) {
  const verdicts = checkTrace(entry.requests);
  if (verdicts.some((verdict) => verdict.type === 'undetermined')) {
    results.push({ entry, status: 'skipped', reason: 'undetermined' });
    continue;
  }
  const expected = verdicts.some((verdict) => verdict.type === 'forbidden') ? 20 : 0;
  let observations;
  try {
    observations = toObservations(entry.requests);
  } catch (error) {
    results.push({ entry, status: 'skipped', reason: error.message });
    continue;
  }
  const file = join(outDir, `trace-${String(index).padStart(4, '0')}.jsonl`);
  writeFileSync(file, `${observations.map((line) => JSON.stringify(line)).join('\n')}\n`);
  const run = spawnSync(EVERYSTATE, ['conform', '-config', CONFIG, '-trace', file, SPEC], { encoding: 'utf8' });
  results.push({
    entry,
    status: run.status === expected ? 'agree' : 'disagree',
    expected,
    actual: run.status,
    file,
    message: run.stdout + run.stderr,
  });
}

const count = (status) => results.filter((result) => result.status === status).length;
const conforming = results.filter((r) => r.status === 'agree' && r.expected === 0).length;
const rejecting = results.filter((r) => r.status === 'agree' && r.expected === 20).length;
console.log(
  `Traces: ${results.length}. Agree: ${count('agree')} (conform ${conforming}, rejected ${rejecting}). Disagree: ${count('disagree')}. Skipped: ${count('skipped')}.`,
);
for (const r of results.filter((x) => x.status === 'disagree')) {
  console.log(
    `\nDISAGREE ${r.entry.file} :: ${r.entry.test} (expected exit ${r.expected}, got ${r.actual})\n${r.message.split('\n').slice(0, 6).join('\n')}`,
  );
}
for (const r of results.filter((x) => x.status === 'skipped'))
  console.log(`SKIPPED ${r.entry.file} :: ${r.entry.test} (${r.reason})`);
process.exitCode = count('disagree') === 0 ? 0 : 1;
