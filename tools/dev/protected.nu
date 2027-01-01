# Lists changes to files that could loosen the checks (check.nu prints them as a warning, not a failure).

# Lint, type and test settings, and the tests that fix layer and vocabulary boundaries. A trailing / means everything below.
const protected = [
  .oxlintrc.json
  eslint.config.mjs
  mise.toml
  tools/dev/
  tools/oxlint/
  tsconfig.json
  src/core/tsconfig.json
  tools/core-env.d.ts
  vitest.config.mts
  tests/repo/imports.test.ts
  tests/repo/core-guard.test.ts
  tests/repo/glossary.test.ts
  tests/repo/diagram-engine-boundary.test.ts
]

# package.json changes often for dependencies and versions, so only the scripts used by the checks are compared.
const protected_scripts = [typecheck test lint "lint:functional" format "format:check"]

# Compared with themselves, dev and main would lose their committed changes, so use the push target instead.
def base-commit [] {
  let branch = ^git rev-parse --abbrev-ref HEAD | str trim
  let ref = match $branch {
    "dev" => "origin/dev"
    "main" => "origin/main"
    _ => "dev"
  }
  let found = ^git merge-base $ref HEAD | complete
  if $found.exit_code == 0 { $found.stdout | str trim } else { "HEAD" }
}

def changed-scripts [base: string] {
  let old = ^git show $"($base):package.json" | complete
  let before = if $old.exit_code == 0 { $old.stdout | from json | get scripts? | default {} } else { {} }
  let after = if ("package.json" | path exists) { open package.json | get scripts? | default {} } else { {} }
  $protected_scripts | where {|k| ($before | get --optional $k) != ($after | get --optional $k) }
}

# Protected changes since the base: committed, uncommitted and untracked.
export def protected-changes [src: path] {
  cd $src
  let base = base-commit
  # --no-renames: a moved file still shows its old path as deleted
  let changed = [
    ...(^git diff --name-only --no-renames $base | lines)
    ...(^git ls-files --others --exclude-standard | lines)
  ]
  let files = $changed | where {|f|
    $protected | any {|p| if ($p | str ends-with "/") { $f | str starts-with $p } else { $f == $p } }
  }
  let scripts = changed-scripts $base
  let package = if ($scripts | is-empty) { [] } else { [$"package.json \(scripts: ($scripts | str join ', '))"] }
  [...$files ...$package] | uniq | sort
}
