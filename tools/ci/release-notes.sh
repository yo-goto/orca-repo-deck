#!/bin/sh
# Prints one version's section of CHANGELOG.md, without its heading, as the GitHub Release body.
# Usage: release-notes.sh <version without the v> [CHANGELOG.md]
# Fails, printing nothing, when the version is malformed or its section is missing or empty.
# POSIX sh and awk only, because the release workflow's runner has no other tools.
set -eu

version=${1:-}
file=${2:-CHANGELOG.md}

if ! printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then
  echo "release-notes: write the version as X.Y.Z without the v: '$version'" >&2
  exit 1
fi

notes=$(awk -v heading="## [$version]" '
  substr($0, 1, length(heading)) == heading { on = 1; next }
  on && /^## \[/ { exit }
  on && (NF || started) { started = 1; print }
' "$file")

if [ -z "$notes" ]; then
  echo "release-notes: $file has no section with a body for $version" >&2
  exit 1
fi

printf '%s\n' "$notes"
