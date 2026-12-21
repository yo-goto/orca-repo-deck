#!/usr/bin/env nu

# Drafts the CHANGELOG section of the next version from the commits since the previous release commit.
# Prints to stdout by default; --write adds it to the top of CHANGELOG.md. Edit the draft by hand before committing.

const root = path self ../..

def main [
  version: string   # next version without the v (e.g. 0.10.0)
  --write           # add to the top of CHANGELOG.md
  --repo: path      # repository to read (default: this worktree)
] {
  let src = $repo | default $root | path expand
  if not ($src | path join cliff.toml | path exists) {
    error make {msg: $"cliff.toml not found: ($src)"}
  }
  if ($version | str starts-with "v") {
    error make {msg: "write the version without the v (e.g. 0.10.0)"}
  }

  let prev = (^git -C $src log --extended-regexp --grep '^chore: release ' -1 --format=%H | str trim)
  if ($prev | is-empty) {
    error make {msg: "no previous release commit (chore: release X.Y.Z) found"}
  }

  let section = (^git-cliff --config ($src | path join cliff.toml) --repository $src --tag $"v($version)" $"($prev)..HEAD" | str trim --right)
  if not ($section | str contains "###") {
    error make {msg: $"($prev | str substring 0..6)..HEAD has no user-facing changes \(feat, fix, perf\)"}
  }

  if not $write {
    print $section
    return
  }

  let file = $src | path join CHANGELOG.md
  let current = if ($file | path exists) { open --raw $file } else { "# Changelog\n" }
  if ($current | str contains $"## [($version)]") {
    error make {msg: $"CHANGELOG.md already has a ($version) section"}
  }
  let head = ($current | lines | first)
  let rest = ($current | lines | skip 1 | str join "\n" | str trim)
  let body = if ($rest | is-empty) { "" } else { $"\n\n($rest)" }
  $"($head)\n\n($section)($body)\n" | save --force $file
  print $"added the ($version) section to ($file). Edit it by hand"
}
