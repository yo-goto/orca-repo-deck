#!/usr/bin/env nu

# Tests for tools/ci/release-notes.sh: runs the script on throwaway changelogs.
# Run: nu tools/dev/tests/release-notes.nu

use std/assert

const root = path self ../../..

const changelog = "# Changelog

## [0.12.0] - 2026-12-23

### Added

- Render math in Markdown diffs.

## [0.11.10] - 2026-12-22

### Fixed

- Keep the tab open.

## [0.11.1] - 2026-12-21

### Fixed

- Fit the editor into the catalog limit.

## [0.11.0] - 2026-12-21

### Added

- Preserve panel state per workspace.
"

def notes [version: string] {
  let file = mktemp
  $changelog | save --force $file
  let result = ^sh ($root | path join tools ci release-notes.sh) $version $file | complete
  rm --force $file
  $result
}

def main [] {
  # only the requested section, without its neighbours
  let middle = notes 0.11.1
  assert equal $middle.exit_code 0
  assert str contains $middle.stdout "Fit the editor into the catalog limit."
  for other in ["Render math" "Preserve panel state" "Keep the tab open" "## ["] {
    assert (not ($middle.stdout | str contains $other)) $"this should be left out: ($other)"
  }

  # the last section has no section after it
  let last = notes 0.11.0
  assert equal $last.exit_code 0
  assert str contains $last.stdout "Preserve panel state per workspace."
  assert (not ($last.stdout | str contains "Fit the editor"))

  # a version is not matched by its prefix, in either direction
  let longer = notes 0.11.10
  assert str contains $longer.stdout "Keep the tab open."
  assert (not ($longer.stdout | str contains "Fit the editor"))

  # no section, or a malformed version, fails and prints nothing to publish
  for version in ["0.99.0" "v0.11.1" "0.1" "0.11.1-rc1" ""] {
    let failed = notes $version
    assert not equal $failed.exit_code 0 $"should fail: ($version)"
    assert equal $failed.stdout ""
  }

  # a section with a heading but no body is not a release note
  let empty = mktemp
  "# Changelog\n\n## [0.2.0] - x\n\n## [0.1.0] - x\n\n- old\n" | save --force $empty
  let blank = ^sh ($root | path join tools ci release-notes.sh) 0.2.0 $empty | complete
  rm --force $empty
  assert not equal $blank.exit_code 0
  print "ok"
}
