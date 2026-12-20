# Test guarantees report

The report lists each invariant in `docs/invariants.md` with its description, test source and recorded execution result. Descriptions come from `invariant: <id>: <description>` in property test titles; there is no separate description to maintain. The source links include line numbers, and the report links to the ledger and input JSON.

## Generate a report

Use a worktree with installed development dependencies, following the project's testing workflow. Run these commands from that worktree's repository root:

```sh
pnpm exec vitest run properties.test.ts --reporter=default --reporter=json --outputFile.json=/tmp/repo-deck-guarantees-results.json
node tools/testing/test-guarantees.mjs /tmp/repo-deck-guarantees-results.json /tmp/repo-deck-guarantees.md
```

`properties.test.ts` selects the property test files. You can also supply results from the full suite or a smaller selection. Run the renderer even if the test command fails: the report should show those failures. The renderer uses the existing TypeScript development dependency to read test declarations without executing test code. It adds no dependencies.

## Read the report

- `passed`: the current test title in that source file passed in the supplied execution.
- `failed`: that test failed.
- `skipped`: Vitest reported the test as skipped, pending or todo.
- `unexecuted`: no result matches that source file and current test title. This includes tests omitted from a filtered run and results with an older description.

The overall run status is separate from individual invariant results. The run start time comes from Vitest JSON when available; it is not the report generation time. The report is an inventory of checks and their observed results. A passing property test is not a mathematical proof or evidence that the entire product specification is covered. Tests outside the invariants ledger, UI checks and manual verification are outside this inventory.

Generate fresh JSON from the same checkout after changes. Matching uses the resolved source file and exact test title, not just the invariant ID. The report cannot establish that the implementation has remained unchanged since an old saved run. Relative links are written for the chosen output location; regenerate the report if you move it.

## Reference checks

The report refuses to generate when ledger rows are malformed, empty, duplicated, missing a test or omit a property test. It also rejects ambiguous invariant declarations, invalid execution data, unsupported result statuses and duplicate matching results. A property test must use a literal `test('invariant: ...', ...)` title; literal `test.skip`, `test.todo` and `test.only` declarations are also readable. Generated or dynamic test registrations require an explicit extension to the reader.

`tests/repo/invariants-ledger.test.ts` remains the existing independent ledger check. The renderer does not replace it or change its requirements. Report generation succeeds for valid failed, skipped and incomplete runs so they can be inspected; its exit status is not a test gate.
