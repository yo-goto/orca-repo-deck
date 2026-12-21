#!/usr/bin/env nu

# Run: nu tools/dev/tests/mutate.nu. A fake mutator records its arguments and returns an exit code.

use std/assert

const tools = path self ..
const runner = '#!/bin/sh
printf "%s\n" "$@" > "$MUTATE_ARGS"
exit "${MUTATE_EXIT:-0}"
'

def with-sandbox [body: closure] {
  let root = mktemp --directory
  let scripts = $root | path join tools dev
  let bin = $root | path join node_modules .bin
  mkdir ($root | path join src/core/git) $scripts $bin
  cp ($tools | path join mutate.nu) ($tools | path join deps.nu) $scripts
  '' | save ($root | path join src/core/git/args.ts)
  '' | save ($root | path join src/core/git/safety.ts)
  mkdir ($root | path join .orca/types)
  $runner | save ($bin | path join mutator)
  chmod +x ($bin | path join mutator)
  let result = try {
    with-env {MUTATE_ARGS: ($root | path join args)} { do $body $root ($scripts | path join mutate.nu) }
    null
  } catch {|e| $e }
  rm --recursive --force $root
  if $result != null { error make $result }
}

with-sandbox {|root, script|
  let result = ^nu $script src/core/git/args.ts src/core/git/safety.ts --since dev | complete
  assert equal $result.exit_code 0
  assert equal (open --raw ($root | path join args) | lines) [--include src/core/git/args.ts --include src/core/git/safety.ts --since dev]
  print 'ok  passes several files and the diff base as separate arguments'
}

with-sandbox {|root, script|
  let result = with-env {MUTATE_EXIT: '1'} { ^nu $script src/core/git/args.ts | complete }
  assert equal $result.exit_code 1
  print 'ok  reports a failure of mutator'
}

with-sandbox {|root, script|
  '' | save ($root | path join outside.ts)
  for files in [[] [outside.ts] [src/core/../../outside.ts] [missing.ts]] {
    let result = ^nu $script ...$files | complete
    assert ($result.exit_code != 0)
    assert not (($root | path join args) | path exists)
  }
  print 'ok  does not run without files, outside src/core/, or on missing files'
}

with-sandbox {|root, script|
  rm --recursive ($root | path join node_modules)
  let result = ^nu $script src/core/git/args.ts | complete
  assert ($result.exit_code != 0)
  assert str contains $result.stderr 'check.nu'
  print 'ok  asks for check.nu when the dependencies are missing'
}
