# devDependencies of a worktree.

# Installs exactly what the lockfile says; does nothing when already up to date.
export def install-deps [src: path] {
  do { cd $src; ^pnpm install --frozen-lockfile }
}

export def require-deps [src: path] {
  if not ($src | path join node_modules | path exists) {
    error make {msg: $"no node_modules in ($src). Run nu tools/dev/check.nu there first"}
  }
}
