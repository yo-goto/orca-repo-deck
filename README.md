# Repo Deck

Every repo in your workspace, on one deck.

Repo Deck is a right-sidebar panel of [Orca](https://github.com/stablyai/orca) that shows every
repository of a project folder at a glance. It is for a folder that holds several repositories with no
common `.git` (for example `project/api`, `project/web`, `project/docs`).

> [!NOTE]
> **Alpha:** Repo Deck is still changing. Features, settings and the look of the panel may change
> between releases.

![Repo Deck listing five repositories with their branches and change counts, above the staged and unstaged files of one of them](assets/screenshot-changes.png)

- **See every repo at once**: branch, changes, ahead/behind and stash of every repository, grouped by
  folder, with a single **Fetch** for all of them. Check what your agents changed across repositories in
  one place, then stage and commit.
- **Read diffs as documents**: a Markdown diff draws Mermaid diagrams, math, tables and images, and marks
  the blocks that changed. Source diffs go side by side or in one column.
- **Scan only what you trust**: only the workspace and the folders you trust are scanned, repositories
  whose own config can run commands are skipped, and the panel discards or deletes nothing without asking.

[Install](#install) · [Getting started](#getting-started) · [Features and settings](docs/features.md)

> [!NOTE]
> **Origin:** Repo Deck started as a fork of
> [orca-git-overview](https://github.com/gino8080/orca-git-overview) by
> [gino8080](https://github.com/gino8080) and builds on its design and code, with thanks. It has since
> gained [security hardening](#scan-only-what-you-trust) and features of its own, and is now developed separately.

## Read diffs as documents

A Markdown diff opens in the **Rendered** view: the old version on the left and the new one on the right,
with Mermaid diagrams, math, tables and images drawn and the changed blocks marked. The words, table cells,
formulas and flowchart nodes that changed inside a block are marked too, and the blocks that did not change
are folded. HTML pages and images have a Rendered view as well. Set **Diff view** to **Text** in the plugin
[settings](docs/features.md#settings) to open them as text instead.

![A Markdown diff in the Rendered view: old and new side by side, with a formula, a table, a flowchart and an image drawn, the changed blocks marked](assets/screenshot-rendered.png)

A source file gets the usual diff, side by side or in one column, in an editor tab and also beside the source
you are editing.

![A diff of one TypeScript file, the old and new versions side by side with syntax colors](assets/screenshot-diff.png)

[Diffs in detail](docs/features.md#diff).

## Scan only what you trust

Reading is all the panel does on its own, apart from temporary diff files (see
[Security notes](docs/security-model.md#security-notes)). Your repositories change only through **Switch**, **Fetch**,
**Stage**, **Unstage**, **Discard**, **Commit**, **Undo Commit**, **New File**, **New Folder** and
**Delete**.

The **Pull request** tab is off by default. Once turned on, it reads GitHub with your `gh` login. The only thing it writes there is the
**Viewed** mark of a file, when you click it (see [GitHub access](docs/security-model.md#github-access)).

- The plugin runs as a `trusted-worker`, with your user's access.
- Only the repository at the active workspace folder and the **Trusted folders** are scanned (see [How repositories are found](docs/security-model.md#how-repositories-are-found)).
- A repository whose own config can run commands is skipped, with a warning in the panel. The check is a deny list, so it may miss something (see [Trust model](docs/security-model.md#trust-model)).
- **Discard**, **Delete**, **Undo Commit** and a branch switch ask first.
- Background reads run without the repository's hooks. The explicit Git actions run them, so do not open folders whose `.git` you received from someone you do not trust.

Orca asks you to approve the plugin's permissions when you install. Repo Deck does not rename
workspaces, hide projects, or open or close terminals (see
[what each permission is used for](docs/security-model.md#permissions)).

[Security](docs/security-model.md) has the details, including how to [revoke trust](docs/security-model.md#revoke-trust).

## Requirements

- Orca `>= 1.4.291`
- `git` >= 2.38 on `PATH` (the content search uses `git grep --max-count`)
- Optional, for the experimental **Pull request** tab only: [GitHub CLI](https://cli.github.com) (`gh`) >= 2.63, logged in
  with `gh auth login`. The tab is hidden until you set **Pull requests** to **On** in the plugin
  [settings](docs/features.md#settings).

## Install

Repo Deck is listed in Orca's community catalog (unreviewed). Install the newest release with the
`orca` CLI, on each machine:

```sh
orca plugin install yo-goto/orca-repo-deck
```

The command first stops with `approval_required` and prints the access the plugin asks for, the
publisher (`yo-goto`), the source repository and the command to re-run with `--approve <fingerprint>`.
Check them before running it. An update that asks for more access stops for approval again.

To stay on one version, add `@<tag or commit>` to the repository name. `orca plugin update` never
moves a commit pin, so upgrade by installing a newer one the same way.

## Getting started

1. Open Orca's right sidebar and pick the **Repo Deck** tab.
2. The repository at the active workspace folder is scanned right away. Other repositories are listed
   as *not trusted yet*: press **Trust** next to one, or **Trust \<folder>** to trust the whole
   workspace folder. You can also set **Trusted folders** in the plugin
   [settings](docs/features.md#settings).

## When to use it

Repo Deck complements Orca's native Source Control view and does not replace it. Use this panel
to see all the repositories of a folder and move between them.

| Your setup | Use |
| --- | --- |
| A folder of **independent git repositories** (each with its own `.git`, none in the parent) | **Repo Deck** |
| A repository holding others in ignored folders, including bare repositories with worktrees | **Repo Deck**, down to **Scan depth** levels |
| A folder workspace with **worktrees attached in Orca** | Orca's Source Control |
| A single repository | Orca's Source Control (Repo Deck lists it and its worktrees) |

The plugin does not manage worktrees. It reads repositories straight from disk.

## Features

The panel has a header and up to three panes: **Repositories**, **Details** (the selected repository,
with the Explorer, Bookmarks, Changes, Branches, Graph and Pull request tabs) and **Commit** (the commit picked in the
graph).

- **Repositories**: search, filter, hide and bookmark them, with a summary in Orca's status bar.
- **Changes and commits**: stage, unstage and discard, commit, and undo the last commit.
- **Diffs**: Markdown, HTML and image diffs drawn, source diffs side by side or in one column (see [above](#read-diffs-as-documents)).
- **History and branches**: commit graph, file history, and a branch switch that is never forced.
- **Pull request** (experimental, off by default): the description, checks, commits and files of the current branch's GitHub pull request.
- **Files**: explorer and bookmarks, search by path or contents, and sending a file to an agent.

![Bookmarked files and folders of five repos in one list, grouped by repo and marked with stars](assets/screenshot-bookmarks.png)

[Features and settings](docs/features.md) describes each of them.

## Known limitations

- The interface is English only.
- **Delete** needs `/usr/bin/trash`, which recent versions of macOS have.
- Large diffs and long lists are truncated.

[All limitations](docs/features.md#known-limitations) has the exact numbers and the rest.

## Develop

See [Development](docs/development.md).

## Acknowledgements

- [orca-git-overview](https://github.com/gino8080/orca-git-overview) by
  [gino8080](https://github.com/gino8080): Repo Deck started as a fork of this plugin and builds on its
  design and code. Thank you.
- [Orca](https://github.com/stablyai/orca): the app and plugin API this runs on.

## License

Repo Deck is licensed under the [MIT License](LICENSE). Bundled components keep their own licenses
(see [Third-party notices](THIRD_PARTY_NOTICES.txt)):

- [Pierre Diffs](https://github.com/pierrecomputer/pierre) and Highlights, which render the diffs, are
  under Apache-2.0. [Their third-party licenses](vendor/pierre-licenses/THIRD_PARTY.txt) have the full texts.
- [markdown-it](https://github.com/markdown-it/markdown-it), [Pele](https://github.com/obsidianmd/pele) and
  [Temml](https://github.com/ronkok/Temml), which render markdown diffs, their diagrams and their math, are under MIT; one of their dependencies is under
  BSD-2-Clause.
  [Their third-party licenses](vendor/markdown-licenses/THIRD_PARTY.txt) have the full texts.
- The optional file icons are copied from
  [Material Icon Theme for Orca](https://github.com/stablyai/orca-plugins/tree/main/plugins/material-icons) 1.2.0,
  which takes them from [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme).
  Both are MIT. Some icons are product logos, which remain trademarks of their owners and are used only to
  show a file's type. This plugin is not affiliated with those projects.
