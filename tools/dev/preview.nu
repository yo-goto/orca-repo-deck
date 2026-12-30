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
  --anatomy           # draw the numbered figures of the terms (tools/preview/out/anatomy.html)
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
  # screenshots.mjs and anatomy.ts build on their own
  if $store { ^node tools/brand/screenshots.mjs }
  if $anatomy { ^node tools/preview/anatomy.ts }
  if not ($store or $anatomy) { ^node tools/preview/build.mjs }
  let pick = if $only != null { [--only $only] } else { [] }
  if $shots != null { ^node tools/preview/capture.mjs --out $shots --width $width ...$pick }
  if $styles != null { ^node tools/preview/capture.mjs --styles --out $styles --width $width ...$pick }
}
