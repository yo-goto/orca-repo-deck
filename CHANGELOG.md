# Changelog

## [0.16.0] - 2026-12-30

### Added

- **ui**: Show running, done and failed on the Refresh buttons
- Highlight changes inside diagrams by default
- **explorer**: List ignored entries in repo.tree behind showIgnored
- **explorer**: Read an ignored folder one level at a time
- **explorer**: Show ignored files and folders dimmed, reading a folder when opened
- **panel**: Lay out panes by a saved order
- **panel**: Reorder panes with a grip, keys and a header menu
- **panel**: Drop the "Select a repo" hint when nothing is selected
- **swipe**: Keep the knob whole and mark it at the edges of the line
- **diff**: Mark the changed parts of a sequence diagram in the rendered diff
- **diff**: Mark the headers of the blocks of a sequence diagram and colour the text of labels

### Fixed

- Paint the label of a changed diagram edge with an opaque mark
- **explorer**: No bookmark item in the menu inside an ignored folder

## [0.15.0] - 2026-12-29

### Added

- Mark the changed leaves of formulas inside edited blocks of the rendered Markdown diff. The experimental `mathHighlight` setting turns it off.
- Mark the changed nodes and edges of flowcharts in the rendered Markdown diff. The experimental `diagramHighlight` setting turns it on.
- Add a Marks button to the larger view of a marked diagram.
- Compare images in the larger view with a swipe line. Turn the line a quarter clockwise from its knob, with labels for the Before and After sides.
- Mark the opened commit's node in the graph with a double ring.
- List the repositories before their statuses on Refresh.
- Draw the panel splitters as a thin line with a knob, and remove their tooltip.

### Fixed

- Keep the sign with the term in the rendered diff when a change could stand in two places.
- Name the side in the marks of a diagram so the larger view keeps its colors.
- Read the statuses of a scan in batches.

## [0.14.0] - 2026-12-27

### Added

- Open the create menu from the blank area below the Explorer tree, and below the content search results.
- Copy the absolute or relative path of a file from the Explorer row menu.
- Pair edited blocks of the rendered Markdown diff by similarity, and highlight the changed words and table cells inside them.
- Show the Untrusted list, the repositories with stored revocation rules, from a button in the header.
- Refresh a single folder from its heading to find its repositories again.
- Pressing Refresh in Details also reads the repository's worktrees again, so removed worktrees drop out of the list.

### Fixed

- Wrap the lines of the skipped repositories notice instead of cutting them.
- Leave formulas and diagrams unmarked inside edited blocks of the rendered diff.

## [0.13.0] - 2026-12-25

### Added

- Open a repository in another app from its actions menu. The apps come from the new `openApps` setting, or from built-in presets when it is empty.
- Select lines of a pull request diff and open a comment draft for them.
- Open Markdown, HTML, and image diffs rendered by default. The new `diffView` setting switches the default to text.

### Fixed

- Draw inline code in the rendered Markdown diff in a bordered monospace chip, readable on the changed-block tints in both themes.

## [0.12.0] - 2026-12-23

### Added

- Render math in Markdown diffs, and draw links, wikilinks, and task list boxes in the rendered view.
- Open the previous revision of a file from the Explorer menu, and step back to an older revision
  from a commit diff.

### Fixed

- Keep viewed marks on pull request files accepted while the pull request reloads.
- Close the vertical axis of the graph lanes and subjects.

## [0.11.1] - 2026-12-21

### Fixed

- Fit the Repo Deck Diff editor into Orca's catalog limit, so the plugin can be listed. It now
  appears as two editors with the same name, each for a different set of files.

## [0.11.0] - 2026-12-21

### Added

- Preserve panel state per workspace and show nested repositories under their parents.
- Search repositories by path or branch and filter branches by name.
- Open diffs from Explorer and Bookmarks, reveal paths in Finder, and preview HTML files.
- Render Markdown, HTML, and image diffs with expanded previews.
- Browse pull request review threads in the panel and diffs.
- Compare pull requests with local changes, including uncommitted files.
- Bookmark repositories and browse bookmarks across repositories.
- Resize graph columns and navigate commit references from their menus.

### Changed

- **BREAKING**: The Pull request tab is now opt-in.
- Move secondary row actions into context menus and keep file search above lists.

### Fixed

- Check SSH signing, git-lfs, and submodule configurations before repository operations.
- Improve worktree removal, narrow diff layouts, line numbers, and bookmark actions.
- Limit rendered diff previews to five files and remove stale previews.

### Performance

- Restore previously visited workspaces without waiting for another scan.

## [0.10.0] - 2026-12-17

### Added

- **editor**: Add an Open file button to the diff tab
- **graph**: Remove a linked worktree from the repository actions
- **branches**: Show how long ago each branch's last commit was
- **branches**: Show a branch in Graph from its row
- **graph**: Switch to a branch from its ref label
- **tree**: Show every folder of a file tree on its own line
- **changes**: Bookmark from Changes and filter by bookmarks
- **core**: Parse gh pr view output into a pull request
- **worker**: Read the pull request of a branch with gh
- **pr**: Add pull request tab and file diffs
- **pr**: Show the title, description and checks of a pull request
- **pr**: Show file status, line counts and commits of a pull request
- **pr**: Sync the viewed state of pull request files with GitHub
- **graph**: Put the load more button at the end of the graph

### Fixed

- Keep the continuation lines of a git error message
- **explorer**: Hide the origin of a git add -N rename
- **panel**: Preserve keyboard focus across redraws

### Performance

- **worker**: Skip the full rescan after repo.fetch
- **pr**: Build the diff of a pull request file from the local commits
