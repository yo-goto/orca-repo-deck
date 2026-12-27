import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { RULES, checkTrace } from '../../tests/panel/write-refresh-model.ts';

const [input, output] = process.argv.slice(2);
if (input === undefined || output === undefined || process.argv.length !== 4) {
  throw new Error('Usage: node tools/testing/trace-check.mjs <calls.jsonl> <report.md>');
}
if (resolve(input) === resolve(output)) throw new Error('Input and output must be different files');

const entries = [];
for (const [index, line] of readFileSync(input, 'utf8').split('\n').entries()) {
  if (line.trim() === '') continue;
  const entry = JSON.parse(line);
  if (typeof entry.file !== 'string' || typeof entry.test !== 'string' || !Array.isArray(entry.requests)) {
    throw new Error(`Invalid call record at line ${index + 1}`);
  }
  entries.push(entry);
}

const checked = entries.map((entry) => ({ entry, verdicts: checkTrace(entry.requests) }));
const all = checked.flatMap(({ verdicts }) => verdicts);
const count = (type) => all.filter((verdict) => verdict.type === type).length;
const escape = (text) => text.replaceAll('|', '\\|');
const byText = (a, b) => a.localeCompare(b);

const perWrite = RULES.map(({ write }) => {
  const own = all.filter((verdict) => verdict.write === write);
  const of = (type) => own.filter((verdict) => verdict.type === type).length;
  return `| \`${write}\` | ${own.length} | ${of('allowed')} | ${of('forbidden')} | ${of('undetermined')} |`;
});

const compareProblems = (a, b) => {
  const byType = byText(a.verdict.type, b.verdict.type);
  return byType !== 0 ? byType : byText(a.entry.file, b.entry.file);
};
const problems = checked
  .flatMap(({ entry, verdicts }) =>
    verdicts.filter((verdict) => verdict.type !== 'allowed').map((verdict) => ({ entry, verdict })),
  )
  .sort(compareProblems);

const lines = [
  '# Write-then-read trace check',
  '',
  `Traces: ${entries.length}. Writes checked: ${all.length}. Allowed: ${count('allowed')}. Forbidden: ${count('forbidden')}. Undetermined: ${count('undetermined')}.`,
  '',
  '- `allowed`: a read the panel makes after that write appears later in the trace.',
  '- `forbidden`: the panel reads after that write whatever the outcome, and no such read follows.',
  '- `undetermined`: the panel reads only after a success, and no such read follows. The outcome is not recorded, so the write may have failed.',
  '- `allowed` does not mean the read belongs to that write: one later read satisfies every earlier write. The model is derived from the code in `src/panel/`, so this checks the tests against it, not the code against a specification.',
  '',
  '| Write | Seen | Allowed | Forbidden | Undetermined |',
  '|---|---|---|---|---|',
  ...perWrite,
  '',
  problems.length === 0 ? 'No forbidden or undetermined writes.' : '## Forbidden and undetermined writes',
  '',
  ...(problems.length === 0
    ? []
    : [
        '| Verdict | Write | Expected read | Test | Trace |',
        '|---|---|---|---|---|',
        ...problems.map(
          ({ entry, verdict }) =>
            `| ${verdict.type} | \`${verdict.write}\` | \`${verdict.expected}\` | ${escape(entry.file)} › ${escape(entry.test)} | ${escape(entry.requests.join(' → '))} |`,
        ),
      ]),
  '',
];
writeFileSync(output, lines.join('\n'));
