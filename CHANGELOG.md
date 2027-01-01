# Changelog

## [0.18.0] - 2027-01-01

### Added

- **graph**: Link the commits that a filter leaves and dash the links that skip some
- **graph**: Show only the matching commits of a search
- **graph**: Keep the opened commit in place when the filter ends
- **graph**: Keep the colour of a commit while the graph is filtered
- **graph**: Add a colour scheme menu with swatches to the toolbar
- **graph**: Count the loaded commits and tell more-loading from a refresh
- **graph**: Move search, remotes and colours out of the toolbar into a bar under the graph
- **rendered**: Draw edited, added and removed code fences with Pierre
- **changes**: Drag changed file rows into the chat as agent references
- **graph**: Draw the filtered graph with long dashes and no halo
- **diff**: Parse Obsidian image embeds and resolve them among a version's files
- **diff**: Read the images of embeds from the files of each version
- **diff**: Show Obsidian image embeds in the rendered diff
- **diff**: Add column limits and pinned units to fold runs
- **diff**: Fold the unchanged columns of a wide table in the rendered diff
- **diff**: Name the columns and rows that only one side has
- **diff**: Give each axis its own button of the block and draw a column band as one vertical line
- **diff**: Lay a column band out as the bar of rows turned a quarter clockwise

### Fixed

- **graph**: Put the colour scheme back when the setting cannot be written
- Put multi-repo back in the plugin description so the catalog search finds it
- **graph**: Say 1 commit in the singular in the Graph bar
- **diff**: Match embed names however their accents are composed
- **diff**: Do not let a symbolic link hide an embedded image in the working tree
- **diff**: Count a column or row of one side only as no change of the other axis
- **diff**: Size the buttons and the width of a column band like the bar of rows turned
- **diff**: Turn the icon of a column band and size its step buttons like those of a row bar

## [0.17.0] - 2027-01-01

### Added

- **diff**: Compare ER diagrams by entity, attribute row and relationship
- **diff**: Highlight the changes inside an ER diagram of a rendered diff
- **diff**: Match table columns by heading in the rendered diff
- **worker**: Take showIgnored in the repo.tree request
- **panel**: Toggle ignored entries with a button in Explorer
- **panel**: Give Explorer a list toolbar of search, sort, view menu and actions
- **panel**: Put the switches of Bookmarks and Changes in the View menu
- **changes**: Reveal files and folders in Explorer from the Changes menu
- **changes**: Add copy path items to the Changes context menu
- Add Copy Path in Workspace to the file and folder menus
- **panel**: Move flat/tree and the repo folder star into the View menu
- **diff**: Add pure fold-run planning for long tables and lists
- **diff**: Align the units of the two sides of an edited block
- **diff**: Add open, refold and open-all of fold pieces
- **diff**: Fold the unchanged rows of a long table in the rendered diff
- **diff**: Fold the unchanged items of a long list, nested lists included
- **diff**: Put one linked block button on both sides and use icons in the fold bar
- **diff**: Add the foldInBlock setting to turn the fold inside long blocks off
- **core**: Add the source line, the attention count and filter, and the count label
- **panel**: Show the header in two rows with an attention button
- **graph**: Show the commit hash at the start of every row
- **rendered**: Mark only the changed rows and items with the change band in Split
- **worker**: Add commit.copyHash to put a commit hash on the clipboard
- **graph**: Copy the full or short hash from the right-click menu of a commit
- **graph**: Add lane colour schemes with light and dark variants
- **graph**: Draw the graph in the selected colour scheme
- **settings**: Add the graphScheme setting
- **panel**: Add fitActions to fold header buttons into an overflow by priority
- **panel**: Move refresh and fetch into a split button in the Repositories header
- **panel**: Move the attention button into the Repositories header
- **panel**: Let the count take a short form before header buttons fold
- **panel**: Move the list filters and the tree switch into a View menu in the Repositories header
- **panel**: Fold the Repositories header buttons into a More actions menu as it narrows
- **graph**: Search commits by hash and message

### Fixed

- **diff**: Colour the circle of an optional end of a marked ER relationship
- **panel**: Keep Refresh buttons visible without hover until they finish
- **editor**: Defer the diff redraw out of the ResizeObserver callback
- **diff**: Compare the items of a changed list in pairs for word marks
- **panel**: Let a refused call of a left-over page pass instead of leaving it uncaught
- **diff**: Point the fold-again arrow where the fold line moves
- **diff**: Pair the items of an edited list by likeness and mark every changed one
- **rendered**: Draw the right of a row band with an outline so the block does not scroll sideways
- **diff**: Join the word marks that short common words cut into pieces
- **worker**: Copy the full hash when commit.copyHash gets an abbreviated one
- **panel**: Name the header action type without the word the glossary avoids
- **panel**: Keep the whole title before the header buttons fold
- **panel**: Line up the labels of the More actions menu
- **graph**: Draw search matches as one band and tighten the search box
- **panel**: Drop the chevronDown icon that dev also added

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
