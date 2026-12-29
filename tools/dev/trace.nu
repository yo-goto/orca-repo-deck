# The step of check.nu that checks the requests the panel tests sent.

# Checks the requests the panel tests sent (recorded by tests/call-log/record-calls.ts) against the write-then-read model.
# A forbidden write fails the step; unverified requests only warn. Run from the repo root.
export def trace-step [calls: path, directory: string] {
  if (open --raw $calls | is-empty) {
    print "skipped: no panel test ran, so no requests were recorded"
    return
  }
  mkdir $directory
  "*\n" | save --force ($directory | path join .gitignore)
  let coverage = ^node tools/testing/protocol-coverage.mjs $calls ($directory | path join protocol-coverage.md)
  print $coverage
  let unverified = $coverage | parse --regex 'Unverified: (?<n>\d+)' | get n.0 | into int
  if $unverified > 0 {
    print $"(ansi yellow)Warning: ($unverified) requests have no test that sends or names them. See ($directory)/protocol-coverage.md(ansi reset)"
  }
  print $"Report: ($directory)/trace-check.md"
  ^node tools/testing/trace-check.mjs $calls ($directory | path join trace-check.md)
}
