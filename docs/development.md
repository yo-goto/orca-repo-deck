# Development

[← README](../README.md)

```sh
orca plugin validate .
orca plugin dev watch .     # load into Orca with logs
pnpm install && pnpm run typecheck # also writes the API typings into .orca/
pnpm test                   # Vitest: parsers, layout, validation, panel and editor DOM (happy-dom)
pnpm run lint               # Oxlint with type-aware rules
pnpm run format             # Oxfmt (format:check only reports)
```

## Development scripts

The scripts in `tools/dev/` work on the worktree they are in. They need [Nushell](https://www.nushell.sh/), pnpm
and the Orca app in `/Applications` (the tests use its test kit). The changelog script also needs
[git-cliff](https://git-cliff.org/). `mise.toml` adds optional shortcuts for them (see below).
The versions are not pinned; the scripts were last checked with Nushell 0.118.0 and git-cliff 2.14.2.

```sh
nu tools/dev/check.nu                      # install from the lockfile, then every check; run before committing
nu tools/dev/check.nu --tests a.test.ts    # only some test files (--coverage, --fix, --file-timeout)
nu tools/dev/preview.nu --shots <dir>      # draw the panel with fake data (--styles, --only, --store, --anatomy)
nu tools/dev/preview-diff.nu dev           # compare computed styles with a sibling worktree
nu tools/dev/mutate.nu src/core/<file>.ts  # mutation testing (--since <ref>)
nu tools/dev/changelog.nu 1.2.3            # draft a release section (--write)
nu tools/dev/dev-plugin.nu                 # load a copy of this worktree into Orca (unload to remove it)
```

`check.nu` writes the time each test file took to `.test-cost/latest.md`, together with the load before the run, and
warns when that load is above half of the CPUs (times measured on a busy machine can be 2 to 6 times too long) or when
lint, type or test settings changed. It also records the requests the panel and editor tests send and checks them against the write-then-read
model (`trace` step, `tools/testing/trace-check.ts`): a forbidden write fails the step; requests that no test sends or
names only warn. Reports: `.test-cost/trace-check.md` and `.test-cost/protocol-coverage.md`. `dev-plugin.nu` copies the worktree to `.dev-plugin/` in the main worktree and loads that copy.

With [mise](https://mise.jdx.dev/) (optional; the scripts run without it) you can list the tasks and run them
from any directory of the worktree. Extra arguments and flags go to the script as they are. Each task is
`nu tools/dev/<name>.nu`; `mise.toml` has no logic of its own.

```sh
mise tasks                                  # list the tasks
mise run check --tests a.test.ts            # = nu tools/dev/check.nu --tests a.test.ts
mise run mutate src/core/<file>.ts --since dev
mise run dev-plugin                         # and `mise run dev-plugin:unload`
```

A new worktree needs `mise trust` once. Do not name a worktree `mise-tasks`: mise reads that directory name as a
folder of task files.

## Releases

Pushing a `vX.Y.Z` tag runs `.github/workflows/release.yml`, which creates the GitHub Release with the
`CHANGELOG.md` section of that version as its body (`tools/ci/release-notes.sh`). The workflow fails, and
publishes nothing, when the section is missing, so write the section before tagging. It uses only `gh` and
`git` from the runner and has the `contents: write` permission.

## Generated files

`src/core/fileicon/data.ts` is generated. To update the icons, run the generator on a checkout of
`plugins/material-icons` from [stablyai/orca-plugins](https://github.com/stablyai/orca-plugins), passing the commit:

```sh
node tools/gen-fileicons.ts <orca-plugins>/plugins/material-icons src/core/fileicon/data.ts <commit>
```

It fails if an SVG contains scripts, event handlers or external references.

To regenerate the Pierre diff bundle and its license notices after installing dependencies, run
`node tools/pierre/build.ts` and commit the updated files in `vendor/`.
The bundle of markdown-it and Pele (the rendered diff) is regenerated the same way with
`node tools/markdown/build.ts`.

## Anatomy

`node tools/preview/anatomy.ts` (or `nu tools/dev/preview.nu --anatomy`) writes `tools/preview/out/anatomy.html`. It draws
the panel for each figure from the preview's made-up data, numbers its parts live and names them with the words of
`GLOSSARY.md`. Nothing is committed, so it is never behind the panel. Open the file in a browser. From 820px wide, each figure and its table sit side by side, and the table stays on screen beside a tall figure; narrower, the table is under the figure. The panels are pictures: they are measured once, after their parts stop moving, and cannot be pressed. Pressing a row of a table, or a number or outline on a figure, highlights the pair and dims the rest; pressing it again, the margin or `Esc` clears it. The table of
parts is `tools/preview/anatomy-parts.ts`, which the tests keep in step with the panel and `GLOSSARY.md`.

