#!/usr/bin/env nu

# Tests for tools/dev/changelog.nu: makes commits in a throwaway repo and checks the output.
# Run: nu tools/dev/tests/changelog.nu

use std/assert

const root = path self ../../..

def commit [repo: string, subject: string] {
  ^git -C $repo -c user.name=t -c user.email=t@t commit --allow-empty --quiet -m $subject
}

def with-repo [body: closure] {
  let repo = mktemp --directory
  ^git -C $repo init --quiet
  cp ($root | path join cliff.toml) ($repo | path join cliff.toml)
  let result = try { do $body $repo; null } catch {|e| $e }
  rm --recursive --force $repo
  if $result != null { error make $result }
}

def draft [repo: string, ...flags: string] {
  ^nu ($root | path join tools dev changelog.nu) 0.2.0 --repo $repo ...$flags e> /dev/null
}

def main [] {
  # changes before the previous release and changes users do not see are left out
  with-repo {|repo|
    commit $repo "feat: before the previous release"
    commit $repo "chore: release 0.1.0"
    commit $repo "feat(explorer): show staged files"
    commit $repo "fix: keep the folder open"
    commit $repo "perf: read one repo"
    commit $repo "feat!: rename the tab"
    commit $repo "refactor: split the panel"
    commit $repo "test: cover the panel"
    commit $repo "docs: describe the tab"
    commit $repo "fix(preview): kill Chrome"
    commit $repo "merge: the tab into dev"
    commit $repo "feat(ui): merge the order into dev"
    let out = draft $repo
    assert str contains $out "## [0.2.0]"
    assert str contains $out "**explorer**: Show staged files"
    assert str contains $out "Keep the folder open"
    assert str contains $out "Read one repo"
    assert str contains $out "**BREAKING** Rename the tab"
    for hidden in ["before the previous" "Split the panel" "Cover the panel" "Describe the tab" "Kill Chrome" "into dev"] {
      assert (not ($out | str contains $hidden)) $"this line should be left out: ($hidden)"
    }
  }

  # fails when there is no user-facing change
  with-repo {|repo|
    commit $repo "chore: release 0.1.0"
    commit $repo "refactor: split the panel"
    let failed = try { draft $repo; false } catch { true }
    assert $failed
  }

  # --write adds to the top and refuses the same version twice
  with-repo {|repo|
    commit $repo "chore: release 0.1.0"
    commit $repo "feat: one"
    "# Changelog\n\n## [0.1.0] - x\n\n### Added\n\n- old\n" | save ($repo | path join CHANGELOG.md)
    draft $repo "--write" | ignore
    let text = open --raw ($repo | path join CHANGELOG.md)
    assert ($text | str starts-with "# Changelog\n\n## [0.2.0]")
    assert str contains $text "## [0.1.0] - x"
    let again = try { draft $repo "--write"; false } catch { true }
    assert $again
  }
  print "ok"
}
