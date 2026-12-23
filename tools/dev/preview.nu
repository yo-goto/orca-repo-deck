#!/usr/bin/env nu

# Builds the preview that draws the panel with fake data. --shots writes screenshots, --styles computed styles.
# --store regenerates the published screenshots (assets/screenshot-*.png).

use deps.nu require-deps

const root = path self ../..

def main [
  --shots: path       # directory for the screenshots (PNG)
  --styles: path      # directory for the computed styles (JSON), to diff before and after a change
  --width: int = 380  # panel width (px)
  --only: string      # comma-separated scenario names (default: all)
  --store             # generate the published screenshots into assets/
  --anatomy           # generate the annotated figures of the terms (docs/anatomy.md)
  --worktree: path    # worktree to draw (default: this one)
] {
  let src = $worktree | default $root | path expand
  if not ($src | path join tools/preview/build.mjs | path exists) {
    error make {msg: $"tools/preview not found: ($src)"}
  }
  require-deps $src
  let shots = if $shots != null { $shots | path expand }
  let styles = if $styles != null { $styles | path expand }

  cd $src
  let node = [node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON]
  # screenshots.mjs and anatomy.mjs build on their own
  if $store { ^$node.0 $node.1 tools/brand/screenshots.mjs }
  if $anatomy { ^$node.0 $node.1 tools/preview/anatomy.mjs }
  if not ($store or $anatomy) { ^$node.0 $node.1 tools/preview/build.mjs }
  let pick = if $only != null { [--only $only] } else { [] }
  if $shots != null { ^$node.0 $node.1 tools/preview/capture.mjs --out $shots --width $width ...$pick }
  if $styles != null { ^$node.0 $node.1 tools/preview/capture.mjs --styles --out $styles --width $width ...$pick }
}
