# Repo Deck

The words used for what the panel shows and for the parts it is made of. New names in code and documents follow this list. `tests/repo/glossary.test.ts` fails when an identifier, a class name or a text on screen (the English dictionary and the manifest) uses an alias listed under `_Avoid_`. `DESIGN.md` covers how the parts look and behave. `nu tools/dev/preview.nu --anatomy` draws the parts on the panel with numbers (`tools/preview/out/anatomy.html`).

## Domain

**Pull request**:
The GitHub request associated with the selected local branch, fetched through `gh`.

**Review thread**:
A comment on a line or a file of a pull request with its replies. It is resolved or not, and outdated once GitHub cannot map it to the current diff.

**Comment draft**:
The empty box that opens under the lines of a pull request diff the reader has selected for a comment, on one side of the diff. Nothing is sent from it yet.

**Check**:
One CI result on the head of a pull request: a GitHub check run or commit status.

**Viewed**:
The mark GitHub keeps, per user, on one file of a pull request once the user has looked at it. It lapses when the file changes.
_Avoid_: reviewed

**Root**:
The folder whose repos the panel lists.
_Avoid_: group, group folder

**Repo**:
A git working directory found under the root and listed by the panel.
_Avoid_: project, package

**Workspace**:
A folder opened in Orca. It is not a git worktree.
_Avoid_: project

**Workspace state**:
What the panel remembers of each workspace and brings back when it becomes active again: the selected repo, the tab, the scroll and the closed sections, and while the panel lives also the searches, the selected file and the graph.

**Worktree**:
A git worktree, never an Orca workspace.

**Repo bookmark**:
The mark on a repo itself. It only picks the repo out in the Repositories pane: nothing is listed in Bookmarks.
_Avoid_: favorite repo, pinned repo

**Repo folder bookmark**:
The folder bookmark of a repo's own folder. It covers every file of the repo, and is listed in Bookmarks without a folder line.

**Folder group**:
A folder between the root and some repos, shown as one level of the repo tree.
_Avoid_: group, directory section

**Nested repo**:
A repo whose folder is inside the folder of another repo, its parent repo. The repo tree shows it under the parent repo's row. The root repo is not treated as a parent.

**Change**:
One file of a repo that differs from the last commit.

**Change group**:
The kind of a change: staged, unstaged, untracked or conflict.
_Avoid_: group, status

**Undo commit**:
Removing the last commit of a repo and putting its changes back in staged.
_Avoid_: amend, revert, uncommit

**Remove worktree**:
Taking a linked worktree off the disk with git, never forced, and, if asked, deleting its branch when it is merged.
_Avoid_: delete worktree, clean up

**Status**:
What a state means to the reader (success, warning, information, danger, conflict or retyped). It chooses the color.
_Avoid_: severity, level

**Hidden repo**:
A repo the user took out of the list.
_Avoid_: skipped

**Skipped repo**:
A repo the panel does not read because doing so is not safe.
_Avoid_: hidden, blocked

**Untrusted list**:
The list of the stored revoked trust rules, one row per rule with its scope, target and **Trust again…** button. A header button, shown while a rule exists, puts it in place of the panes. It reads the rules themselves, so it also lists a rule whose repo the scan does not find.

**Revoked trust**:
An explicit rule that prevents the plugin from using a repo, its nested repos, or all worktrees sharing its Git common directory. It overrides trusted folders and automatic workspace trust until explicitly restored.

**Previous revision**:
The commit that last changed a file, shown as its diff against the parent. Reached from the context menu of a file of the Explorer or Bookmarks, also when the file has no changes now. A rename is followed. The **Older revision** button of that diff steps to the next older commit of the file.

## Screen

**Panel**:
The whole view of the plugin in Orca's right sidebar.
_Avoid_: sidebar, screen

**Bookmarks pane**:
The pane between the Repositories pane and the Repo pane. It lists the bookmarks of every repo, under one folder disclosure per repo, and its header counts them and their changed files.
_Avoid_: global bookmarks, all bookmarks

**Header**:
The fixed top of the panel: two rows (the root name, then the **Source line**) and the notices below them. The panel-wide actions are in the Repositories pane header.

**Pane**:
A vertical part of the panel that can be collapsed and scrolls on its own. There are three: the Repositories pane, the Repo pane (labeled Details, for the selected repo) and the Commit pane (the selected commit).
_Avoid_: section, area, detail

**Pane grip**:
The ⋮⋮ handle at the start of a movable pane's header. Dragging it, or pressing Alt and an arrow key on it, moves the pane. The Commit pane has none: it follows the Repo pane.

**Pane header**:
The title row of a pane. It stays visible while the pane's content scrolls, and collapses the pane.

**Splitter**:
The draggable boundary between two panes, or between the lanes column and the subject column.
_Avoid_: sash, divider

**Tab**:
One of the views of the Repo pane: Explorer, Bookmarks, Changes, Branches, Graph or Pull request.

**Section**:
A collapsible group of rows inside a pane, such as the staged changes.
_Avoid_: group, pane

**Row**:
One line of a list, such as a repo, a file or a commit.
_Avoid_: item, entry

**Lanes column**:
The left part of the Graph tab, with the lanes and their nodes. It scrolls sideways on its own.

**Subject column**:
The right part of the Graph tab, with the subject and ref labels of each commit. It scrolls sideways apart from the lanes column, and the two scroll up and down together.

**Graph filter**:
The button in the search box of the Graph tab (and Cmd+Enter) that shows only the commits that match the search, the uncommitted line and the opened commit. It is off while the box is empty, and the search clearing the box turns it off.

**Filtered Graph**:
The Graph tab while the **Graph filter** is on: it shows only the commits that match the search, the uncommitted line and the opened commit, and joins them with **Gap links**.
_Avoid_: filtered view, search result graph

**Gap link**:
The dashed link in the **Filtered Graph** that joins a commit to the nearest commit still shown along its first parents, passing over commits the filter does not show. The uncommitted line is dotted on its first row, and that dotting is not a gap link; where its link passes over commits, the link below that row is one.
_Avoid_: skipped link, dashed edge, hidden link

**Gap count**:
The number in the tooltip of a row of the **Filtered Graph**: how many commits its **Gap link** passes over. The uncommitted row has it too, when its link passes over commits.

**Graph bar**:
The strip at the bottom of the Graph tab's frame, under the rows and outside their scroll. On the left it says `End of history`, or holds the **Load more** button (which turns like the Refresh button while it loads; its tooltip says how many commits it loads); on the right are the number of commits loaded and the button of colour swatches, which opens the menu of the colour schemes. It is not in the **View menu**.

**Menu item**:
One action in a menu that opens from a button or a right click. It is not a row.

**Folder disclosure**:
The collapsible line of a folder: a folder group, a folder in a file tree or a folder bookmark. It is built like a section but is not one.
_Avoid_: directory section, folder section

**Notice**:
A message block that reports a result or a problem.
_Avoid_: note, banner, alert

**Rendered diff**:
The view of a diff that shows both versions rendered instead of their lines: a markdown file block by block, an HTML file as two pages with the changed elements outlined, an image file as two pictures.

**Block**:
A top-level part of a markdown document (heading, paragraph, list, table, diagram), the unit the rendered diff pairs, marks and folds.

**Fold bar**:
The line of a long table or list of the rendered diff that stands for the unchanged rows or items folded away, with buttons that open a few of them or all of them. A fold bar that stands for what it opened offers to fold it back toward the fold that remains.

**Change band**:
The coloured area, with a line along its left edge, that marks a change of the rendered diff: red for the old version, green for the new one. An edited table or list has it on each changed row or item, in Unified (where the table or list is drawn once) and in Split alike; any other changed block has it as a whole.

**Enlarged view**:
A diagram or an image of the rendered diff shown large, over the whole tab.

**Swipe**:
A mode of the enlarged view that lays After over Before and cuts After at a comparison line the reader drags.

**Marks button**:
A button of the enlarged view of a diagram with marks; it takes the colors of the marks off and on, in that view only.

**Rendered page**:
An HTML file shown as a web page, in a browser tab of Orca, instead of its source.
_Avoid_: HTML preview

**Editor diff view**:
The "Repo Deck Diff" choice beside Source in Orca's editor: the working-tree diff of the changed file that has the same contents as the open one.

## Markers

**Tab drop marker**:
The vertical line at a tab's edge that shows where a dragged tab will be inserted.

**Status dot**:
The colored dot before a repo name.

**Status letter**:
The one-letter state of a changed file.
_Avoid_: code

**Staged mark**:
The `S` before the status letter of a file in the Explorer and Bookmarks tabs: its changes are staged. It is dimmed when more changes are not staged.
_Avoid_: staged badge

**Ignored entry**:
A file or folder that .gitignore excludes. Explorer lists it, dimmed and in italics with an **Ignored mark**, only while **Show ignored files** of the **View menu** is on; a folder is read when opened, and it cannot be staged. Not a **Hidden repo**.
_Avoid_: hidden

**Ignored mark**:
The ⊘ where an **Ignored entry** has its status letter. Its tooltip says `Ignored by .gitignore`.

**View menu**:
The icon button at the end of the search box and sort of a list (in the Graph tab, at the end of the toolbar, holding **Remotes**) that opens the switches of what the list shows, checked while on, and below a separator the actions that show their state. In Explorer it holds **Show ignored files**, which starts as the setting of the same name (once switched, the switch decides, for every repo, and is remembered), and **Bookmark the repo folder**. The files of Changes, a commit and a pull request have **Tree by folder** in it. A dot on the button means a switch that narrows or changes the list differs from what it starts as; **Tree by folder** and the actions never set it.

**Bookmark filter**:
A switch that narrows a list to what is bookmarked: an item of the **View menu** of the Repositories pane and of the Changes tab. In the Changes tab that is the changes of bookmarked files and of files under bookmarked folders. In the Repositories pane it is the repos that have a repo bookmark, not those with other bookmarks.
_Avoid_: star filter

**Shortened path**:
A bookmark path with folders left out or cut to their first letter so that it fits. The last name stays whole.
_Avoid_: truncated path, abbreviated path

**Branch filter**:
The box at the top of the Branches tab. It narrows the local and remote branches to those whose name matches.

**Repo search**:
The search box of the Repositories pane. It lists the repos whose name or branch matches.

**Attention button**:
The red `!N` button at the start of the buttons of the Repositories pane header; it stays while the pane is collapsed. N counts the repos that are unreadable or in conflict, each once, and its tooltip names the two counts. It is not shown at zero. Pressing it narrows the Repositories pane to those repos, and pressing it again lists every repo.

**Refresh menu**:
The split button at the end of the Repositories pane header. Its left part refreshes every repo; its arrow opens a menu with **Refresh all** and **Fetch all**. It stays while the pane is collapsed, and shows a running fetch as busy.

**More actions menu**:
The `…` button of the Repositories pane header, shown only while the header is too narrow for all its buttons. It holds what was folded, in this order of folding: the hidden counter, the skipped counter, the **View menu**, the search. A dot on it means the skipped counter is folded.

**Source line**:
The second row of the header. It names the workspace the panel lists. When the panel lists the `rootDir` setting instead, or cannot tell which workspace is active, it says so in the warning color, with a warning mark.

**Count pill**:
A filled counter on a repo row, such as the number of modified files.
_Avoid_: badge, chip

**Ref label**:
The name of a branch or tag shown on a commit.
_Avoid_: ref chip, badge

**More refs button**:
The `+N` on a row of the Graph tab when its commit has more than one ref. A row shows one ref label, and this opens a menu with the others.

**Section count**:
The number of rows in a section or pane, at the end of its title.
_Avoid_: badge

**Local PR diff**:
The changes from the merge-base of the PR base commit and local HEAD through the working tree, including unpushed commits and uncommitted changes. GitHub Viewed marks and review threads apply only to the GitHub PR diff.
