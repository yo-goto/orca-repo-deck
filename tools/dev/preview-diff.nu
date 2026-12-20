#!/usr/bin/env nu

# Captures the computed styles of the preview in a base worktree and in this one, and lists the differences
# per scenario and theme. Exits with 1 when they differ.
# The captures stay under --out/<worktree name>/ (default: a temporary directory). Do not commit them.

const root = path self ../..

def capture [worktree: path, dir: path, only: any, shots: bool] {
  let pick = if $only != null { [--only $only] } else { [] }
  let opts = if $shots { [--shots ($dir | path join shots)] } else { [] }
  ^nu ($root | path join tools/dev/preview.nu) --worktree $worktree --styles $dir ...$opts ...$pick
}

# Differing properties as a {element, prop, base, work} table. An element on one side only has prop (added) or (removed).
def diff-styles [a: path, b: path, ignore: list<string>] {
  let x = open $a
  let y = open $b
  ($x | columns) ++ ($y | columns) | uniq | each {|k|
    let p = $x | get -o $k
    let q = $y | get -o $k
    if $p == $q {
      []
    } else if $p == null {
      [{element: $k, prop: '(added)', base: '', work: ''}]
    } else if $q == null {
      [{element: $k, prop: '(removed)', base: '', work: ''}]
    } else {
      ($p | columns) ++ ($q | columns) | uniq
      | where {|c| ($p | get -o $c) != ($q | get -o $c) and not ($ignore | any {|r| $c =~ $r }) }
      | each {|c| {element: $k, prop: $c, base: ($p | get -o $c), work: ($q | get -o $c)} }
    }
  } | flatten
}

def main [
  base: string            # base worktree: a path, or the name of a sibling worktree (e.g. dev)
  --only: string          # comma-separated scenario names to compare (default: all)
  --ignore: string        # comma-separated CSS properties to leave out; `*` allowed (e.g. '--orca-*')
  --out: path             # where to keep the captures
  --reuse                 # keep the base captures already in --out
  --shots                 # also take PNGs, to compare by eye
  --limit: int = 20       # differences shown per file
] {
  let out = if $out != null { $out | path expand } else { mktemp -d -t preview-diff.XXXXXX }
  let base_dir = if ($base | path type) == dir { $base } else { $root | path dirname | path join $base } | path expand
  let base_name = $base_dir | path basename
  let work_name = $root | path basename
  if $base_name == $work_name { error make {msg: "the base worktree must have a different name from this one"} }
  let a = $out | path join $base_name
  let b = $out | path join $work_name
  let ignore = if $ignore == null { [] } else {
    $ignore | split row ',' | each {|p| '^' + ($p | str trim | str replace -a '.' '\.' | str replace -a '*' '.*') + '$' }
  }

  let names = if $only != null { $only | split row ',' } else { [] }
  let wanted = {|f| ($names | is-empty) or (($f | path basename | str replace -r '-(dark|light)\.json$' '') in $names) }
  let have_base = $reuse and ($a | path exists) and (ls $a | where name =~ '\.json$' | where {|r| do $wanted $r.name } | is-not-empty)
  if not $have_base { capture $base_dir $a $only $shots }
  capture $root $b $only $shots

  let files = ls $a | append (ls $b) | where name =~ '\.json$' | get name | path basename | uniq | sort
    | where {|f| do $wanted $f }
  let results = $files | each {|f|
    let pa = $a | path join $f
    let pb = $b | path join $f
    let diffs = if not ($pa | path exists) {
      [{element: '', prop: '(only in work)', base: '', work: ''}]
    } else if not ($pb | path exists) {
      [{element: '', prop: '(only in base)', base: '', work: ''}]
    } else {
      diff-styles $pa $pb $ignore
    }
    {file: $f, count: ($diffs | length), diffs: $diffs}
  }

  let changed = $results | where count > 0
  for r in $changed {
    print $"== ($r.file): ($r.count)"
    print ($r.diffs | first $limit | update element {|d| $d.element | str substring (-80..) } | table --width 200)
  }
  print ($results | select file count | table)
  print $"captures: ($out)"
  if ($changed | is-not-empty) { exit 1 }
}
