#!/usr/bin/env nu

# Tests for tools/dev/protected.nu (run: nu tools/dev/tests/protected.nu)
# Builds a throwaway repo and checks which changes are listed.

use std/assert
use ../protected.nu protected-changes

def --wrapped git [...args: string] {
  ^git -c user.name=test -c user.email=test@example.com -c commit.gpgsign=false -c core.hooksPath=/dev/null ...$args
}

def write [file: string, content: string] {
  mkdir ($file | path dirname)
  $content | save --force $file
}

def package [scripts: record, version: string = "1.0.0"] {
  {version: $version, scripts: $scripts} | to json | save --force package.json
}

def commit [] {
  git add -A
  git commit -q -m c
}

# Runs the closure inside a repo whose dev branch has every protected file committed.
def with-repo [body: closure] {
  let repo = mktemp --directory
  let result = try {
    do {
      cd $repo
      git init -q -b dev
      for f in [.oxlintrc.json eslint.config.mjs tsconfig.json src/core/tsconfig.json tools/core-env.d.ts tools/oxlint/local.mjs vitest.config.mts tests/repo/imports.test.ts tests/repo/core-guard.test.ts tests/repo/glossary.test.ts src/a.ts] {
        write $f "before"
      }
      package {lint: "oxlint --deny-warnings", test: "vitest run"}
      commit
      do $body $repo
    }
    null
  } catch {|e| $e }
  rm --recursive --force $repo
  if $result != null { error make $result }
}

def test [name: string, body: closure] {
  do $body
  print $"ok  ($name)"
}

test "no change lists nothing" {
  with-repo {|repo| assert equal (protected-changes $repo) [] }
}

test "unprotected files and the package.json version are not listed" {
  with-repo {|repo|
    write src/a.ts "after"
    write tests/repo/other.test.ts "new"
    package {lint: "oxlint --deny-warnings", test: "vitest run"} "2.0.0"
    assert equal (protected-changes $repo) []
  }
}

test "uncommitted changes are listed, staged or not" {
  with-repo {|repo|
    write .oxlintrc.json "after"
    write src/core/tsconfig.json "after"
    git add src/core/tsconfig.json
    assert equal (protected-changes $repo) [.oxlintrc.json src/core/tsconfig.json]
  }
}

test "untracked, deleted and moved files are listed" {
  with-repo {|repo|
    write tools/oxlint/new.mjs "new"
    rm eslint.config.mjs
    git mv tests/repo/core-guard.test.ts tests/repo/renamed.test.ts
    assert equal (protected-changes $repo) [eslint.config.mjs tests/repo/core-guard.test.ts tools/oxlint/new.mjs]
  }
}

test "package.json is listed with the names of the changed check scripts" {
  with-repo {|repo|
    package {lint: "oxlint", "lint:functional": "eslint src/core", test: "vitest run"}
    assert equal (protected-changes $repo) ["package.json (scripts: lint, lint:functional)"]
  }
}

test "a feature branch lists committed changes since it left dev" {
  with-repo {|repo|
    git switch -q -c feat/x
    write tsconfig.json "after"
    commit
    git switch -q dev
    write vitest.config.mts "changed on dev"
    commit
    git switch -q feat/x
    assert equal (protected-changes $repo) [tsconfig.json]
  }
}

test "dev lists changes not pushed to origin/dev" {
  with-repo {|repo|
    git update-ref refs/remotes/origin/dev HEAD
    write tools/core-env.d.ts "after"
    commit
    assert equal (protected-changes $repo) [tools/core-env.d.ts]
  }
}

test "a change under tools/dev/ is listed" {
  with-repo {|repo|
    write tools/dev/check.nu "new"
    assert equal (protected-changes $repo) [tools/dev/check.nu]
  }
}

test "a change to mise.toml is listed" {
  with-repo {|repo|
    write mise.toml "new"
    assert equal (protected-changes $repo) [mise.toml]
  }
}
