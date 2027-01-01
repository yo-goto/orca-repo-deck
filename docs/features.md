# Features

[← README](../README.md)

The panel has a header and up to three panes: **Repositories**, **Details** (the selected repository,
with the Explorer, Bookmarks, Changes, Branches, Graph and Pull request tabs) and **Commit** (the commit picked in the
graph).


## Repositories

- A row shows the repository's branch (or `detached HEAD`), or why git cannot read it.
- A row counts staged, modified, untracked and conflicted files.
- A row shows the commits ahead of and behind the upstream, or `no upstream`.
- A row shows the number of stashes.
- In the flat list, and within a folder group, the repositories with the most changes come first.
- **Only with changes** hides the clean repositories.
- A button in the Repositories header opens a search box, which lists the repositories whose name or branch matches.
- The Repositories header ends with a split button. **Refresh all repos** is its left part; the arrow on its right opens a menu with **Refresh all N repos** and **Fetch all N repos (git fetch)**, both for every repository that is not hidden, whatever the list is narrowed to. While a fetch runs, the Refresh button shows it as busy. The split button and the attention button stay when the pane is collapsed.
- The **View** menu of the Repositories header holds **Only with changes**, **Only bookmarked** and **Tree by folder**. A dot on its button means a switch differs from what a panel never touched shows.
- When the header is too narrow, the count reads `2` instead of `2 / 7` (the tooltip has the whole), and then the buttons fold into a **More actions** (`…`) button, in this order: the hidden counter, the skipped counter, the View menu, the search. The menu of **More actions** has what was folded. A dot on it means the skipped counter is folded.
- The star on a repository row bookmarks the repository itself. It adds nothing to the Bookmarks lists. Worktrees are bookmarked separately.
- **Only bookmarked** lists the repositories bookmarked with that star, in the same order and tree. It works with **Only with changes**, and is remembered.
- Repositories are grouped by folder. A chain of folders with a single child is one group, such as `projects/app/.worktrees`.
- In the tree, a repository inside another repository's folder is shown under that repository's row. The root repository is the exception.
- A folder group shows how many of its repositories have changes.
- A folder group can be collapsed.
- One button switches between the folder tree and a flat list.
- The eye button of a repository hides it. The eye button of a folder hides the repositories in it.
- A hidden repository is left out of the list, the header counts and Fetch.
- A button with the number of hidden repositories shows them again, so they can be restored.
- Hidden repositories stay hidden after the panel reloads.
- The list of skipped repositories can be dismissed. A warning button with their number opens it again,
  and it comes back by itself when a repository is skipped that you have not dismissed, or for a new reason.
  A long path or reason wraps onto the next line instead of being cut with an ellipsis.

## Header and status bar

- The header has two rows. The first has the name of the scanned folder and the Untrusted button when there is one.
- The second row (the source line) names the active workspace. When the panel lists the `rootDir` setting instead (no workspace found, or none with a repository), or cannot tell which workspace is active, the row is in the warning color with a mark, and its tooltip tells the folder listed.
- The attention button (`!2`, red) sits in the Repositories header, and stays there while the pane is collapsed. It counts the repositories that git cannot read or that have conflicts, each once, with the two counts in its tooltip. Pressing it lists only those repositories, and pressing it again lists them all. It is not shown when none needs attention, and the list shows every repository again at that point. The filter is not kept when the panel is reopened.
- The count in the Repositories header is the number of repositories listed. While a filter or the search leaves some out, it reads `shown / total` (`2 / 7`). Hidden repositories are not part of the total, unless the hidden repositories are shown.
- **Refresh all repos** scans the folder again. The list is updated first (repos found and gone); the status of each repo is then read one by one, and a row shows a spinner in place of its dot, with the status from before, until its own is read. A repo new to the list appears when its status is read, those new first. The status bar is updated once, when all are read.
- A Refresh button (all repos, this repo, this folder) turns while it works, shows a check for about a second when it is done, and a warning mark if it failed. With reduced motion set in the system, three dots stand in for the turning.
- After **Refresh all repos**, the header says what changed (`Refreshed: 2 changed · 1 new · 1 gone`) and goes away by itself after 8 seconds. It says nothing when no repo changed. A repo that could not be read stays in the message until it is clicked.
- **Fetch all** runs `git fetch` in every repository that is not hidden, without tags.
- The result of Fetch has one line per repository. It goes away by itself only when every repository succeeded.
- The panel scans again when the Orca workspaces change.
- With `refreshSeconds` set, the panel also scans again at that interval, while it is shown.
- Orca keeps the panel while another sidebar tab is shown. Coming back shows it as it was left and scans again. Orca keeps
  only a few hidden panels, so it may load from the start.
- The Orca status bar shows how many repositories are unreadable, in conflict, changed or behind.
- The status bar is updated every 120 seconds, also while the panel is closed.
- While a trust revocation rule is stored, a header button with the number of rules shows the Untrusted list in place of the
  panes, and pressing it again brings the panes back. Each row is one rule (This repo only, This repo and nested repos, or
  All worktrees of this repository), with its **Trust again…** button. An All worktrees row also lists its git directory
  and the worktrees stored with it. The list reads the stored rules, so it shows a rule whose repository the scan no longer
  finds. If the rules cannot be read, the button shows a mark and the list gives the reason.

## Panes and tabs

- A pane can be collapsed with its header.
- The Repositories, Bookmarks and Details panes can be reordered: drag the grip (⋮⋮) at the start of a header onto another pane, press Alt+Up or Alt+Down on the grip, or right-click a header for **Move up**, **Move down** and **Reset pane order**. The Commit pane always stays right below Details. The order is the same for every repository and survives panel reloads.
- The splitter of a pane that sits below Details resizes that pane (dragging it up makes the pane taller).
- The splitter between two panes is a thin line with a knob in the middle. It resizes the panes, by dragging or with the arrow keys.
- The panel reopens with the same repository, tab, pane sizes and collapsed sections.
- **Refresh this repo** in the Details header reads only the selected repository.
- **Refresh this folder** on a folder heading of the Repositories pane (tree view) finds the repositories and worktrees in
  that folder again, and leaves the rest of the list as it is. It lists a worktree made in the folder since the last scan.
- A button in the Details header opens the repository's workspace in Orca.
- On a narrow panel the tabs show only their icons. Hovering one shows its name.
- A tab can be dragged onto another to reorder them. A vertical marker shows where it will land.
- **Alt+Left/Right** moves the focused tab.
- The tab order is the same for every repository and survives panel reloads.
- A list that fails to load shows the reason in its place.
- Right-clicking a file or folder offers the actions that have no button on its row.
- Right-clicking the blank area below the file tree offers New File and New Folder at the repository root.
- The context menu of a folder opens or closes many folders at once: **Expand All**, **Collapse All** and
  **Collapse Sibling Folders**.

## Changes

- Files are grouped into Conflicts, Staged and Changes. With `changesLayout` set to `split`, untracked files have a section of their own.
- Each file has a status letter.
- The list can be flat or a tree: **Tree by folder** in the View menu. There is no file count above the list; each section shows its own.
- Clicking a file opens its diff in an editor tab. With `changesClick` set to `open`, it opens the file instead (a deleted file still opens its diff).
- Hovering a file offers the native Orca diff, and opening the file (or its diff, when a click opens the file).
- Hovering a file that is not untracked offers its history, under the row.
- Hovering a file offers stage (`+`) or unstage (`-`). Conflicted files have neither.
- Hovering a folder or a section header offers the same for all of its files, conflicts left out.
- Hovering an unstaged or untracked file offers discard. So does a folder or a section that holds one.
- Discard asks first, under the row, or at the top of the folder or section with the number of files.
- Discarding an unstaged change brings back the staged (or committed) content.
- Discarding an untracked file deletes it.
- The star on a file or folder bookmarks it, as in the Explorer. The star of a bookmarked path stays visible.
- **Only bookmarked**, in the View menu after the sort, lists the changes of bookmarked files and of files under bookmarked folders. It works with the path search, and is remembered.
- While filtered, the folder and section buttons act on the listed files only.
- When the filter hides staged files, a line under **Commit** says they are committed too.

## Commit

- The message box at the top of Changes commits the staged files, with the **Commit** button or ⌘/Ctrl+Enter.
- With nothing staged or an empty message, nothing is committed and the panel says why.
- The button is disabled from the click until the repository has been read again.
- The draft message is kept per repository until a commit succeeds.
- A refused commit (by a hook, for example) shows the reason.
- **Undo Commit** asks first, then removes the last commit and leaves its changes staged (`git reset --soft`).
- Undo Commit warns when the commit may already be pushed.
- Undo Commit puts the commit message back in the message box if the box is empty.
- The first commit and merge commits cannot be undone.

## Diff

- A diff opens in an editor tab named after the file (`<file name>.gitdiff`), for working-tree changes, commits and file history.
- The diff of a commit has an **Older revision** button in its header. It opens the diff of the next older commit that changed the file, in the same tab (a renamed file gets the tab of its old name). It is disabled when the file has no older commit.
- Opening the same file name again reuses the tab. With `diffTabs` set to `single`, every diff reuses `preview.gitdiff`.
- The diff shows the two versions side by side (split) or in one column (unified).
- With `diffLayout` set to `auto`, it is split only when the tab is wide enough, and switches as the tab is resized.
- The **Split** / **Unified** buttons in the tab header switch the open tab.
- A markdown file (`.md`, `.markdown`) also has **Text** / **Rendered** buttons. Rendered shows the old version on the left and the new one on the right (one above the other in a narrow tab), with mermaid diagrams, math, tables and images drawn and the changed blocks marked. **Split** / **Unified** also switch the rendered view, except for an added or deleted document, which has one side only. In **Unified**, an edited table or list is drawn as one block: unchanged rows and items show once, and a changed one shows the old row or item and then the new one (a table whose header changed, or a block past a size limit, keeps the two blocks).
- How Rendered decides what to mark, and when it marks a whole block instead, is in [How the rendered diff compares documents](diff-strategy.md).
- Rendered keeps each changed block, one block around it and the heading above it, and folds the rest. **Show all** opens the whole document.
- In a table of 12 rows or more, or a list of 12 items or more, Rendered also folds the unchanged rows or items inside a changed block, keeping two around each change (and the header row of a table); a run of fewer than 3 unchanged ones is shown instead. A nested list folds on its own, so a change deep in a long nested list shows only its surroundings. An ordered list keeps its numbers. The fold bar shows how many are folded away (just the number when the table is narrow), with **↑ 5** and **↓ 5** (the ones next to the change first) and **All**; once some are opened, a bar next to the fold that remains has a button to fold them back toward it. Above each side of the block, one button for each way it folds (rows or items, columns) opens all the folds of that way while any remains folded, and folds them all once none does, nested lists included. Both sides open and fold together, and either side's buttons work. A table whose unchanged rows cannot be paired between the two sides, or of over 400 rows (the header row counts), and a list of over 2000 items are not folded. A table of 8 columns or more folds its unchanged columns the same way: it keeps one column around each change and the first column (a run of fewer than 3 unchanged columns is shown instead), and shows the fold as a narrow band in the header with **← 3**, **→ 3** and **All**; a band that opened has a button to fold it back. Rows and columns fold and open on their own, so a long and wide table shows the open rows of the open columns, and it has two buttons above the block, one for the rows (↓) and one for the columns (→), each opening or folding its own. A table whose unchanged columns cannot be paired between the two sides is not folded by column.
- In a changed block Rendered also marks what changed inside it: the changed words of a paragraph or quote (Japanese too), and of each changed item of a list (an item added or removed is marked whole, and one where only a link target or a checkbox changed gets a lighter mark; a short common word between two changes is marked with them), and the changed cells of a table (a row that has no counterpart is marked whole). A paragraph, a list item or a table cell of over 2000 characters, or a table of over 400 rows, is not compared by words. How the columns of a table are matched, and the limits, are in [How the rendered diff compares documents](diff-strategy.md#step-4-inside-a-changed-block).
- Rendered draws a code span (`` `code` ``) in a monospace font on a bordered, shaded background, apart from the text around it. A code fence keeps its own block style.
- Rendered draws math written as `$…$` inside a line and as `$$` around a block (or `$$…$$` inside a line, which is displayed as a block). `$…$` takes no space inside the dollars and no digit after the closing one, so "costs $5 and $6" stays text, and so does an escaped `\$`. Math inside a code fence or code span is left as written. Math that cannot be drawn is shown as its source. Nothing in it can run a script or load a file.
- Of the HTML in the document, Rendered shows only tables (without attributes other than the spans) and images. It follows no link. A diff cut at 400 KB cannot be rendered. A pull request diff can be rendered when its commits are in the local repository and the diff of the whole file fits in 400 KB, or when the file is added or deleted; otherwise **Rendered** is disabled.
- Rendered draws links (`[text](url)`, `<url>`) and wikilinks (`[[Note]]`, `[[Note|label]]`, `[[Note#Heading]]`) as underlined text that does nothing when clicked; hovering a link shows its target, and a block whose link target alone changed is marked as changed. A block that only writes the same content differently (`**a**` and `__a__`, a paragraph reflowed) is not marked. A wikilink shows its label, or `Note > Heading`, and is not looked up. `![[…]]` stays text. A task list box (`- [ ]`, `- [x]`) at the start of a list item is drawn as a checkbox that cannot be changed; a changed box marks its list as changed.
- Rendered shows the images of the repository (`![]()`, `<img>` and the Obsidian embed `![[image]]`; PNG, JPEG, GIF, WebP, SVG), each version as the diff compares it, and marks a block whose image file alone was replaced. An image from `http` or `https` is never loaded. It stays as its alt text, as do images outside the repository, symbolic links, files over 1 MB, images past 4 MB in one diff or the first 50 of a version, and Git LFS content that is only a pointer. An embed names a file by its path from the repository root or the document, or by the end of a path (a bare name is enough); in each version it finds the file among that version's files (the working tree counts untracked files, not ignored ones). Among several files of one name the one nearest to the document is shown, and when two are as near as each other, none: the embed stays as its alt text. `![[image|300]]` and `![[image|300x200]]` set the size, and any other text after `|` is the alt text. Names with spaces or Japanese work, and a name matches however its accents are composed (macOS writes them decomposed). An embed of a note or a PDF stays as it is written. Obsidian's settings (`.obsidian/`) are not read, and a vault that is only a folder of the repository is resolved from the repository root. A pull request needs its commits in the local repository to show images. **Repo Deck Diff** beside Source shows fewer images: its diff and images together must fit in the 1 MiB that Orca accepts from a plugin, which leaves about 700 KB for images.
- An HTML file (`.html`, `.htm`) has **Text** / **Rendered** buttons too. Rendered shows both versions as pages, each in its own scrolling frame, and outlines the elements that differ (red before, green after). Nothing is folded. An added or deleted file shows one page without outlines.
- The pages get their `<style>`, `style` attributes, the repository stylesheets of `<link rel="stylesheet">` (256 KB a file, 1 MB and 20 files a version) and the repository images of `<img>` (limits as above), each version as the diff compares it. A line above the pages says when the styles differ. To see a changed stylesheet the HTML file needs changed lines of its own.
- The pages run no script, follow no link and load nothing from `http` or `https`. `@import` and `url()` in a stylesheet file are not followed, `<base>` is ignored, and styles that select links by their address (`a:link`) do not apply. A diff cut at 400 KB and a pull request follow the same rules as for markdown.
- A changed image file is shown as two pictures, before and after. When the diff has no lines to show, this is the only view.
- Clicking a diagram or an image of the rendered view, or pressing **Enter** on it, enlarges it over the whole tab. The
  enlarged view has two sizes and, for a picture both versions have, switches between before and after, or to **Swipe**.
- **Swipe** lays the After picture over the Before one, both at the scale of the larger and from the top-left corner, and cuts After at a comparison line through a knob; the line starts in the middle. Drag the line to move it, or the knob to move both. Click the knob (or press Enter on the line) to turn the line a quarter clockwise around the knob (the line, the Before / After split and the labels swing round together, unless the system asks for less motion): After goes from the right to the bottom, the left, the top. Focus the line and press the arrow keys to move it (Shift for a larger step, Home and End for the edges). At an edge the knob stays whole, and the knob swaps its colors so that the edge is plain. Small Before and After labels say which side is which, and fade out when the line comes to them.
- A diagram with marks (changed nodes, edges, messages, participants, notes, blocks, entities, attribute rows and relationships, in red and green) has a **Marks** button beside Before / After / Swipe in its enlarged view. Pressing it takes the colors off, to compare the pictures as drawn, in Swipe as well; pressing it again brings them back. It starts on each time the view opens, and does not change the marks in the block. An image, or a diagram without marks, has no button.
- In common source files, picking **Repo Deck Diff** beside Source shows the changes of the saved file.

## File history

- It lists the commits that touched the file, following renames.
- Picking a commit opens the diff of the file in that commit.

## Branches

- Local branches and remote branches are listed. The remote ones start collapsed.
- A box above the lists filters both by name, ignoring case. Every word typed must match, and the remote list opens while filtering. **Esc** clears the box.
- Picking a branch asks before switching to it.
- The button on a row opens the Graph tab with the history of that branch.
- Switching is never forced: when git refuses, the panel shows why.
- Switching to a remote branch creates a local branch that tracks it.

## Graph

- The commit graph has lanes, and branch and tag labels on the commits.
- The toolbar of the graph has the branch selector, a search button and the View menu. The search button shows the search box in a row under the toolbar; the row also shows while the box holds text. The search box finds commits by their hash and message (a part of either, case ignored; words separated by spaces must all be found). Only the commits already loaded are searched. Every row stays: the commits that match are marked, the others are dimmed, and the box shows the place of the current match (`2 / 5`). Enter, or the down arrow button in the box, goes to the next match, and Shift+Enter, or the up arrow button, to the previous one, wrapping around; the buttons are off while nothing matches. Escape clears the search, and Escape in an empty box hides the row; the button hides it too and clears the text. The text is not saved. The filter button in the box (or Cmd+Enter) shows only the commits that match, apart from the uncommitted line and the opened commit, which stay (dimmed when they do not match). The links are drawn again between the commits left: one that passes over commits that are not shown (followed along their first parents) is dashed (a gap link), and the tooltip of its row says how many (`Commits not shown below: 34`). Commits loaded later are filtered too, and moving to the next and previous match works as before. The filter needs a query: it turns off when the box is emptied, and stays when the branch changes. When the filter ends (the box emptied, or the button pressed again), the opened commit stays where it stood in the view while the other commits come back around it. A dashed link stays dashed down to the commit it reaches; where a link that passes over nothing joins the same lane, the lane is solid from that row down. The uncommitted line is dotted on its first row only: where its link passes over commits, the link below that row is a gap link, and the tooltip of the uncommitted row counts them. A commit keeps the colour it had before the filter, unless a lane already open at its row has that colour: it then takes the lowest colour that no open lane uses, as in the graph without the filter.
- The lanes and the subjects are two columns that scroll sideways on their own. Opening a commit scrolls the lanes to its node and emphasizes it. A graph wider than 120px starts at that width, with a splitter (a thin line with a knob) between the columns: drag it to resize them, up to the width of the graph. The width is remembered.
- It shows the history of the current branch at first. A selector shows one local branch or all branches. A remote branch is shown from the Branches tab.
- Clicking a branch label asks before switching to that branch.
- With all branches shown, **Remotes** in the View menu includes or leaves out the remote ones. A dot on the View button means Remotes is off.
- The bar at the bottom of the graph frame has, on the left, `End of history` once nothing more can be loaded, or the **Load more** button while there is more (its tooltip says how many commits it loads). The button turns like the Refresh buttons and is off while it loads. On the right, the number of commits loaded comes before the button of colour swatches, which opens a menu of the schemes, each with swatches in the colours of the current theme. Choosing one writes the `graphScheme` setting and redraws the graph at once; a change in the Settings screen redraws it too.
- Uncommitted changes are a row on top, which opens the Changes tab.
- **Load more** extends the list.
- Picking a commit opens the Commit pane with its author, date, message and files. The message after its first line opens on request.
- Clicking a file of the commit opens its diff at that commit.

## Pull request

> [!WARNING]
> **Experimental:** the Pull request tab is not finished yet. What it shows and how it works may change
> between releases.

- The tab is shown only with `pullRequests` set to `on`. It is off by default.
- It shows the GitHub pull request of the branch checked out in the selected repository, through `gh`.
- It is read when the tab is opened, and when you refresh.
- The title, state and base and head branches stay at the top, with a button that opens the pull request on GitHub.
- **Description**, **Checks**, **Commits**, **Comments** and **Files** are sections. **Checks** starts open when a check is failing or running.
- **Open full text** opens the description in an editor tab.
- Clicking a file opens its diff. It is built from the local commits when they are there, and read from GitHub otherwise.
- **Comments** lists the review threads, read only. A row opens the comments, and **Show in diff** opens the diff at that line. Comments that are not on a line (the conversation and the text of a review) are not listed.
- The diff of a file shows its threads under their lines, in the Text view. Resolved ones are folded to one line, and outdated ones are only in the list. A diff shows the threads of the last time the tab was read.
- In the diff of a pull request, pressing a line number selects that line, and Shift or a drag widens the selection. The **+** that shows on the line under the pointer selects lines the same way. A **comment draft** box opens under the last selected line and keeps what was typed while the selection moves or the layout changes. Nothing is sent to GitHub yet. A selection must stay on one side of the diff (before or after the change). A diff drawn as a plain table (too large, or without highlighting) cannot select lines and says so. The Changes tab has no selection.
- The box on a file marks it as **Viewed** on GitHub. A file that changed after you viewed it is marked **Updated**.
- Commits that are not pushed yet are counted, as the pull request does not include them.

## Explorer

- The tracked and untracked files of the repository are shown as a tree. Deleted files are left out, and so are ignored files unless Show ignored files of the View menu is on (see below).
- Show ignored files, in the View menu (the slider button after the sort of the list), turns the files and folders that `.gitignore` excludes on and off at once, for every repository. It is checked while on. The `showIgnored` setting is only what it starts as: once switched, the switch decides, and it is remembered. A dot on the View button means the switch differs from the setting. The entries are shown dimmed and in italics, with ⊘ where the status letter is (tooltip `Ignored by .gitignore`), closed and apart from the changes: no stage buttons, no star on a folder. A folder is read one level at a time when opened, up to 2000 files and folders, and says when it shows fewer. The files inside it have no star, and a content search leaves ignored files out. A bookmark of an ignored file stays saved while Show ignored files is off, and is found again when it is on.
- Empty folders are shown.
- Folders start collapsed.
- Changed files have the status colors and letters of the Changes tab. A folder takes the color of the strongest change inside it.
- A file with staged changes has an `S` before its status letter, dimmed when more changes are not staged.
- Clicking a file opens it.
- Hovering a file or folder offers stage (`+`) and unstage (`-`) for the changes in it, deletions included and conflicts left out.
- While the list is filtered by path, a folder button acts on the matching changes only.
- **Open Previous Revision**, in the context menu of a file of the Explorer or of Bookmarks, opens the diff of the commit that last changed the file, against its parent. A rename is followed. A file that was never committed says so and opens nothing.
- Hovering a file offers **Send to agent**, which types the file's path into an agent terminal.
- Hovering a file offers **Reveal in Orca's Explorer**.
- **Reveal in Finder** in the context menu of a file, a folder or the empty area of the list (the repository) selects it in Finder. macOS only.
- **Copy Absolute Path**, **Copy Relative Path** and **Copy Path in Workspace** in the context menu of a file or a folder in Explorer, Bookmarks and Changes (and of the empty area of the Explorer list) put the path on the clipboard. The relative path is from the repository root, the workspace path from the folder opened in Orca (left out for a repository outside it). macOS only.
- Dragging a file gives its path (an `@` mention inside the workspace).
- A new file or folder can be created from the context menu or the add button of a folder. A name ending in `/` makes a folder.
- **Delete** in the context menu asks first, then moves the file or folder to the Trash.
- **Show in Changes** in the context menu of a changed file or folder opens the Changes tab filtered to that path. The filter matches parts of paths, so `docs/` also lists `sub/docs/`.

## Bookmarks

- The star on a file or folder of the Explorer bookmarks it. Bookmarks are saved per repository.
- A folder bookmark shows its files as a tree. A file bookmark shows the file with its folder.
- **Bookmark the repo folder**, in the View menu of the Explorer (and, while on, of the Bookmarks tab), lists all of the repository's files directly in Bookmarks, including ones created later. While it is on, the other bookmarks of that repository are not listed; they stay saved and come back when it is turned off.
- Status colors and letters, stage, unstage, the context menu and Show in Changes work as in the Explorer.
- **Only with changes**, in the View menu after the sort, keeps the changed files of each bookmark and hides clean file bookmarks.
- A bookmark whose path no longer exists is struck through, and can be removed with its star.
- A path that does not fit is shortened (see `bookmarkPathDisplay`). Hovering shows the full path.

## Bookmarks pane

- The Bookmarks pane, under Repositories, lists the bookmarks of every repository that has one. Hidden and skipped repositories are left out.
- Its header counts the bookmarks and the changed files they cover, also while the pane is collapsed.
- Each repository is one collapsible line. Its rows work as in the Bookmarks tab.
- The button on a repository line opens its Changes tab in the Details pane.
- **Show in Details**, in the menu of a file or folder of a bookmark list (the pane and the Bookmarks tab), selects its repository and shows it in the Explorer tab.
- The search box has its own text, and searches the paths or the contents under each repository's bookmarks.
- The sort order (within each repository) and **Only with changes** are shared with the Bookmarks tab.

## Search, sort and icons

- The Changes, Explorer and Bookmarks lists can be filtered by path. Every word typed must match. **Esc** clears the box.
- They can be sorted by path, file name, extension or status. The choice is kept per tab.
- The bar above each of these lists (and the Bookmarks pane) has the search box, the sort and the View menu, in that order. The View menu holds the switches that narrow or widen the list, checked while on: Show ignored files in Explorer, Only bookmarked in Changes, Only with changes in Bookmarks, and Tree by folder in Changes. In Explorer it also holds Bookmark the repo folder, below a separator. A dot on the View button means a switch that narrows the list differs from what it starts as; Tree by folder and the bookmark never set it. The files of a commit and of a pull request have a View menu with Tree by folder alone.
- In Explorer and Bookmarks, the button at the end of the search box makes it search the file contents instead. **Enter** runs a search of two characters or more.
- A content search lists the files that hold every word, with the lines found. Clicking a line opens the file.
- With `fileIcons` set to `material`, files and folders in Changes, Explorer and commit files have the icons of Orca's Material Icons theme.

## Settings

| Key | Meaning |
| --- | --- |
| `pullRequests` | The experimental Pull request tab: `on` or `off` (default). A change applies when the panel is shown again. |
| `showIgnored` | Whether Explorer lists the files and folders ignored by `.gitignore` until Show ignored files of the View menu is switched: `on` or `off` (default). A change applies when the panel is shown again, unless the switch has been used. |
| `revokedTrust` | JSON rules managed by Untrust and Trust again. These override both forms of trust. |
| `trustedDirs` | One absolute path per line (`~/` allowed; `:` also separates paths, `;` on Windows). The **Trust** buttons add a line. |
| `autoTrustWorkspace` | Repositories of the active workspace scanned without a trusted folder: `off`, `root` (default, the workspace folder only) or `children` (also one level below). |
| `scanDepth` | How many folder levels below the workspace are searched (0-6, default 3). |
| `rootDir` | Absolute path of a folder searched for git repositories (fallback only, must be inside a trusted folder). |
| `changesLayout` | Sections of the Changes tab: `vscode` (default, Staged and Changes, with untracked files under Changes as in VS Code) or `split` (Staged, Changes and Untracked). |
| `changesClick` | What clicking a file in the Changes tab does: `diff` (default) or `open`. Deleted files always show the diff. |
| `htmlClick` | How an `.html` / `.htm` file opens from Explorer, Bookmarks and Changes: `source` (default) or `render`, a browser tab of Orca where the scripts of the page run. The context menu offers the other way. |
| `diffTabs` | Which tab a diff opens in: `per-file` (default, `<file name>.gitdiff`) or `single` (one shared `preview.gitdiff` tab, replaced on each click). Orca's native diff and opening a file are not affected. |
| `diffLayout` | Layout of the Git Diff tab when it opens: `auto` (default, side by side when the tab is at least `diffSplitMinWidth` wide, one column otherwise), `split` or `unified`. The **Split** / **Unified** buttons in the tab header switch the open tab. |
| `diffView` | View of a Markdown, HTML or image diff when the Git Diff tab opens: `rendered` (default) or `text`. A diff that cannot be rendered (cut at the size limit, or only the lines around the changes) opens as text. The **Text** / **Rendered** buttons switch the open tab. |
| `diffSplitMinWidth` | Narrowest tab width in pixels that still shows the split layout with `diffLayout` = `auto` (200-4000, default 800). |
| `mathHighlight` | Experimental. `on` (default) or `off`: in a rendered Markdown diff, mark the changed letters, numbers and operators inside a formula (the block is marked either way). Formulas of the two sides are compared in order, and only when both sides have as many; a long formula is marked whole. Applies to diffs opened after the change. |
| `foldInBlock` | Experimental. `on` (default) or `off`: in a rendered Markdown diff, fold the unchanged rows of a table of 12 rows or more, the unchanged columns of a table of 8 columns or more, and the unchanged items of a list of 12 items or more around the changes. Applies to diffs opened after the change. |
| `diagramHighlight` | Experimental. `on` (default) or `off`: in a rendered Markdown diff, mark the changed parts inside a flowchart, a sequence diagram and an ER diagram (the block is marked either way). Other diagram types, a diagram with more than 200 parts, and diagrams that cannot be matched are marked whole. What counts as a part and when a diagram is marked whole: [Diagrams](diff-strategy.md#diagrams). Applies to diffs opened after the change. |
| `fileIcons` | Icons of the file lists (Changes, Explorer and commit files): `off` (default, the generic file icon) or `material` (the file and folder icons of Orca's Material Icons theme, with its light variant on light themes). The icons are bundled with the plugin, so they do not follow the icon theme chosen in Orca. |
| `bookmarkPathDisplay` | How a bookmark path that does not fit is shortened: `start` (default, `…/components/table`), `middle` (`packages/…/table`) or `initials` (`p/w/s/table`). Folders that tell two listed paths apart stay. Hovering shows the full path. |
| `graphScheme` | Colours of the lanes in the Graph tab: `default` (the 12 colours, the same on light and dark themes), `colour-blind` (Okabe-Ito, 8 colours), `muted` (Paul Tol, 9 colours), `vivid` (8 colours), `catppuccin` (Latte and Mocha, 8 colours), `gruvbox` (7 colours), `tableau` (Tableau 10) or `carto-safe` (CARTO Safe, 12 colours). `colour-blind`, `muted`, `catppuccin`, `gruvbox` and `carto-safe` have a light and a dark variant that follow the theme of Orca; the others use the same colours on both. A graph with more lanes than the scheme has colours reuses them from the first. |
| `refreshSeconds` | Automatic refresh interval; `0` = manual. |

## Known limitations

- The interface is English only (`src/core/i18n/i18n.ts`).
- A change of `pullRequests`, `changesLayout`, `changesClick`, `htmlClick`, `fileIcons`, `bookmarkPathDisplay` or `graphScheme` applies when the panel is shown again (`graphScheme` also applies at once when it changes while the panel is shown)
  (pick another sidebar tab and come back).
- The active workspace is found by the id Orca reports. Without it (older Orca), workspaces with the same name and branch are ambiguous when mapping the active workspace to a folder.
- Diffs larger than 400 KB are truncated.
- The Changes tab lists at most 2000 changed files.
- File history lists the newest 200 commits, and the graph at most 2000.
- A content search shows at most 20 lines per file and 1000 in total.
- **Delete** needs `/usr/bin/trash`, which recent versions of macOS have. Elsewhere it reports that moving to the Trash is not available.
- The Explorer and Bookmarks tabs list at most 5000 files (a bookmark beyond that shows as not found), and color only the first 2000 changed files.
- Hidden repositories are left out of the panel only: the status bar item still counts them.
- Hiding a folder hides the repositories it holds at that moment. Repositories added to it later (a new worktree, for example) are shown.
