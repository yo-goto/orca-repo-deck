#!/usr/bin/env nu

# Runs mutator on the given src/core/ files. --since limits it to the Git diff.

use deps.nu require-deps

const root = path self ../..

def main [
  ...files: string   # files to mutate, relative to the worktree
  --since: string    # run and report only the diff from this Git ref
] {
  if ($files | is-empty) { error make {msg: "name the files to mutate (e.g. src/core/git/args.ts)"} }
  let missing = $files | where {|f| not ($root | path join $f | path exists) }
  if ($missing | is-not-empty) { error make {msg: $"files not found: ($missing | str join ', ')"} }
  let core = ($root | path join src core | path expand) + (char path_sep)
  let outside = $files | where {|f|
    not ($root | path join $f | path expand | str starts-with $core) or not ($f | str ends-with '.ts')
  }
  if ($outside | is-not-empty) { error make {msg: $"name TypeScript files under src/core/: ($outside | str join ', ')"} }

  require-deps $root
  cd $root
  if not (".orca/types" | path exists) { ^orca plugin types . | ignore }
  let bin = $root | path join node_modules .bin mutator
  let includes = $files | each {|f| [--include $f] } | flatten
  let diff = if $since == null { [] } else { [--since $since] }
  let ok = try { ^$bin ...$includes ...$diff; true } catch { false }
  if not $ok { exit 1 }
}
