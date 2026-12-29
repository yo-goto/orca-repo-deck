#!/usr/bin/env nu

# Tests for tools/dev/trace.nu (run: nu tools/dev/tests/trace.nu)
# Runs trace-step in a throwaway repo that has two requests and no worker tests, using the real scripts in tools/testing.

use std/assert

const root = path self ../../..
const module = path self ../trace.nu

def record [name: string, requests: list<string>] {
  {file: tests/panel/a.test.ts, test: $name, requests: ($requests | each {|r| {name: $r} })} | to json --raw
}

# Runs the closure in a repo whose PluginRequests lists file.stage, repo.status and repo.log.
def with-repo [body: closure] {
  let repo = mktemp --directory
  mkdir ($repo | path join src/protocol) ($repo | path join tests/worker) ($repo | path join tools)
  ln -s ($root | path join tools/testing) ($repo | path join tools/testing)
  "interface PluginRequests {\n  'file.stage': unknown;\n  'repo.status': unknown;\n  'repo.log': unknown;\n}\n" | save ($repo | path join src/protocol/requests.ts)
  let result = try { do { cd $repo; do $body $repo }; null } catch {|e| $e }
  rm --recursive --force $repo
  if $result != null { error make $result }
}

def write-calls [repo: string, lines: list<string>] {
  let calls = $repo | path join calls.jsonl
  ($lines | each { $"($in)\n" } | str join) | save --force $calls
  $calls
}

# Runs trace-step in a child nu from the current directory, so its printed output and its failure can be read.
def run-step [calls: string, directory: string] {
  let run = ^nu --no-config-file -c $"use ($module) trace-step; trace-step ($calls) ($directory)" | complete
  {code: $run.exit_code, out: ($run.stdout | ansi strip)}
}

def test [name: string, body: closure] {
  do $body
  print $"ok  ($name)"
}

test "an empty record is skipped without writing reports" {
  with-repo {|repo|
    let out = $repo | path join out
    let run = run-step (write-calls $repo []) $out
    assert equal $run.code 0
    assert str contains $run.out "skipped: no panel test ran"
    assert (not ($out | path exists))
  }
}

test "an allowed trace writes both reports and a .gitignore without warning" {
  with-repo {|repo|
    let out = $repo | path join out
    let run = run-step (write-calls $repo [(record stages [file.stage repo.status repo.log])]) $out
    assert equal $run.code 0
    assert str contains $run.out "Unverified: 0."
    assert str contains $run.out "Forbidden: 0."
    assert (not ($run.out | str contains "Warning"))
    assert ($out | path join trace-check.md | path exists)
    assert ($out | path join protocol-coverage.md | path exists)
    assert equal (open --raw ($out | path join .gitignore)) "*\n"
  }
}

test "a request that no test sends or names only warns" {
  with-repo {|repo|
    let out = $repo | path join out
    let run = run-step (write-calls $repo [(record stages [file.stage repo.status])]) $out
    assert equal $run.code 0
    assert str contains $run.out "Unverified: 1."
    assert str contains $run.out "Warning: 1 requests have no test"
  }
}

test "a forbidden write fails the step but the reports are still written" {
  with-repo {|repo|
    let out = $repo | path join out
    let calls = write-calls $repo [(record "forgets to read" [file.stage])]
    let run = run-step $calls $out
    assert equal $run.code 1
    assert str contains $run.out "Forbidden: 1."
    assert str contains (open --raw ($out | path join trace-check.md)) "forbidden"
    assert ($out | path join protocol-coverage.md | path exists)
  }
}
