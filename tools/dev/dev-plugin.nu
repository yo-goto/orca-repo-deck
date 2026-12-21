#!/usr/bin/env nu

# Copies this worktree into .dev-plugin/, renames the copy so it can be told apart, and loads it into Orca.
# All worktrees share the one folder in the main worktree, so loading another worktree just replaces its contents.

const root = path self ../..

def dest [] {
  ^git -C $root rev-parse --path-format=absolute --git-common-dir | str trim | path dirname | path join .dev-plugin
}

def main [
  --no-load   # copy only
] {
  let dest = dest
  let synced = $dest | path join .synced.json

  let branch = (^git -C $root branch --show-current | str trim)
  let label = if ($branch | is-empty) { ^git -C $root rev-parse --short HEAD | str trim } else { $branch }

  let files = (
    ^git -C $root ls-files -z --cached --others --exclude-standard
    | split row (char nul)
    | where {|f| $f != "" and ($root | path join $f | path exists) }
    | uniq
  )

  mkdir $dest
  # The folder ignores itself, so the main worktree needs no .gitignore entry for it.
  "*\n" | save --force ($dest | path join .gitignore)
  for f in ($files | where $it not-in [orca-plugin.json .gitignore]) {
    let to = $dest | path join $f
    mkdir ($to | path dirname)
    cp ($root | path join $f) $to
  }

  if ($synced | path exists) {
    for f in (open $synced | where {|f| $f not-in $files and $f != ".gitignore" }) {
      rm --force ($dest | path join $f)
    }
  }
  $files | to json | save --force $synced

  let m = open ($root | path join orca-plugin.json)
  $m
  | update name $"($m.name) \(dev: ($label)\)"
  | update contributes.panels ($m.contributes.panels | each {|p|
      $p | update title $"($p.title) \(dev: ($label)\)" | upsert icon hammer
    })
  | update contributes.statusBarItems ($m.contributes.statusBarItems | each {|s|
      $s | update text $"($s.text) \(dev\)" | upsert icon hammer
    })
  | to json --indent 2
  | save --force ($dest | path join orca-plugin.json)

  print $"copied ($root | path basename) \(($label)\) to ($dest)"

  if not $no_load {
    ^orca plugin dev load $dest
  }
}

# Removes the loaded dev copy from Orca
def "main unload" [] {
  ^orca plugin dev unload (dest)
}
