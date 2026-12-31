#!/usr/bin/env nu

# Installs devDependencies, then runs typecheck, format, lint, tests and the tests of these scripts on this worktree.

use deps.nu install-deps
use protected.nu protected-changes
use trace.nu trace-step

const root = path self ../..

# Directories measured by --coverage. protocol/ has types only.
const coverage_dirs = [src/core src/worker src/panel src/dom src/editor]

def step [name: string, cmd: closure] {
  print $"\n=== ($name)"
  let ok = try { do $cmd; true } catch { false }
  {step: $name, ok: $ok}
}

def script-tests [] {
  for test in [changelog mutate protected release-notes trace] {
    if $test == "changelog" and (which git-cliff | is-empty) {
      print "skipped changelog: git-cliff is not installed"
    } else {
      ^nu $"tools/dev/tests/($test).nu"
    }
  }
}

def main [
  --fix                       # rewrite files with the formatter (default: check only)
  --tests: string             # comma-separated test files to run (default: all)
  --file-timeout: int = 120   # limit per test file in seconds, after which its process is killed
  --coverage                  # report coverage (core, worker, panel, dom, editor)
] {
  cd $root
  install-deps $root
  if not (".orca/types" | path exists) { ^orca plugin types . | ignore }

  let bin = $root | path join node_modules .bin
  let scripts = open package.json | get scripts
  let fmt_args = $scripts.format | split row ' ' | skip 1
  let lint_args = $scripts.lint | split row ' ' | skip 1
  let functional_args = $scripts.lint:functional | split row ' ' | skip 1
  # The projects come from the typecheck script, so check.nu and `pnpm run typecheck` cannot drift apart.
  let projects = $scripts.typecheck | split row '&&' | each { str trim } | where {|c| $c starts-with 'tsc -p ' } | each { split row ' ' | last }
  let selected = if $tests != null { $tests | split row ',' } else { [] }

  # Vitest also lists files that were never loaded, at 0%
  let coverage_args = if $coverage {
    [--coverage.enabled --coverage.reporter=text ...($coverage_dirs | each { $"--coverage.include=($in)/**/*.ts" })]
  } else { [] }

  let cost_input = mktemp --tmpdir test-cost.XXXXXX
  let cost_args = [--reporter=default --reporter=json $"--outputFile.json=($cost_input)"]

  let calls_file = mktemp --tmpdir protocol-calls.XXXXXX

  # Read before anything runs: the run's own load must not count as other work keeping the machine busy.
  let load_before = (^node -p "require('os').loadavg()[0].toFixed(2)" | str trim)

  let results = [
    ...($projects | each {|project| step $"typecheck ($project)" { ^($bin | path join tsc) -p $project } })
    (step format { ^($bin | path join oxfmt) ...(if $fix { [] } else { [--check] }) ...$fmt_args })
    (step lint { ^($bin | path join oxlint) ...$lint_args })
    (step functional { ^($bin | path join eslint) ...$functional_args })
    (step test { with-env {TEST_FILE_TIMEOUT: $file_timeout PROTOCOL_CALLS_OUT: $calls_file} { ^($bin | path join vitest) run ...$coverage_args ...$cost_args ...$selected } })
    (step trace { trace-step $calls_file .test-cost })
    (step scripts { script-tests })
  ]
  try {
    ^node tools/dev/test-cost-report.ts $cost_input .test-cost ($selected | sort | str join ",") ($coverage | into string) ($file_timeout | into string) $load_before
  } catch { print "Test cost report unavailable" }
  rm $cost_input $calls_file
  # Only reports; orphans and unverified invariants never change the exit code
  try { ^node tools/testing/ledger-orphans.ts } catch { print "Ledger coverage unavailable" }

  print ""
  print ($results | update ok {|r| if $r.ok { "ok" } else { "FAIL" } })
  let changed = protected-changes $root
  if ($changed | is-not-empty) {
    print $"(ansi yellow)Warning: protected files changed. Make sure the checks were not loosened(ansi reset)"
    for f in $changed { print $"  ($f)" }
  }
  if ($results | any {|r| not $r.ok }) { exit 1 }
}
