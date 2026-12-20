# Diff behavior matrix

The diff controls matrix shows which body, view buttons and layout each combination should offer, alongside its test result. It describes the pure controls decision; DOM wiring and visual appearance still need their own checks.

The expected behavior lives in `tests/fixtures/diff-controls.ts`, shared by the tests and the report. It is independent of the implementation. The completeness test checks that each combination has exactly one expectation. Each of the 80 combinations runs as a separate test, so one failure does not hide the results of the other combinations.

## Generate a report

Use a worktree with installed dependencies, following the project's testing workflow. From that worktree, run:

```sh
pnpm exec vitest run tests/core/diff-controls.test.ts --reporter=default --reporter=json --outputFile.json=/tmp/repo-deck-diff-results.json
node tools/testing/diff-matrix.mjs /tmp/repo-deck-diff-results.json /tmp/repo-deck-diff-matrix.md
```

Run the second command even when the tests fail: the failed combinations belong in the report. Generate fresh results from the same checkout whenever reviewing a change. Existing reports describe their recorded run, not the current code.

The renderer needs only Node's built-in TypeScript support, already required by this project's Node version. It adds no dependencies. The report is ordinary Markdown and can be opened in an editor or Obsidian.

## Read the matrix

Each row contains file kind, sides, chosen view, completeness, chosen layout, expected body, expected view buttons, effective layout and result.

- `passed`: that exact combination and expectation passed in the supplied result.
- `failed`: that combination failed.
- `skipped`: Vitest reported it as skipped, pending or todo.
- `unexecuted`: the specification defines it, but the supplied result has no matching execution.
- `undefined`: the expected behavior is missing from the specification table.

`open` offers Text / Rendered; `rendered-disabled` offers them with Rendered disabled; `none` offers neither. An effective layout of `fixed` offers no Split / Unified choice.

The run's overall status appears separately from the row totals. Report generation succeeds for failed or incomplete test runs so their results can be inspected; its exit status is not a test gate. Invalid JSON, unsupported result statuses and duplicate results fail generation. The report matches the source test file and exact test name, including the expected outputs, so a changed expectation cannot inherit the previous expectation's passing result. It cannot establish that the implementation has not changed since a saved run.

This is a complete enumeration of the defined controls axes, not a claim of complete product behavior coverage. Properties, regressions and integration tests remain separate evidence.
