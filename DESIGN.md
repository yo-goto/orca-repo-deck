# DESIGN

Guidelines for the look and interaction of the Repo Deck panel (`src/panel/`) and the diff editor (`src/editor/`). Anything that types or tests can verify is left to them; this file records only the intent that is hard to read from the code.

## Context

- The panel lives in Orca's right sidebar. It is roughly 300–400px wide and shares its height with other panels
- The question to answer at a glance is "which repository has something going on". Put one repository or file on each row, and show its state with a small badge and a color
- It is used in both dark and light themes. When the Orca theme changes, the panel is not reloaded: only the CSS variables are replaced

## Principles

- The words for the parts of the panel are in `GLOSSARY.md`
- The panel is a fixed header over panes. The Bookmarks pane covers every repo, so it sits apart from the Repo pane of the selected one, and its header tells about changes while it is collapsed. Each pane scrolls on its own, so that a long repo list never pushes the selected repo out of sight. Which panes there are and how tall they are is decided in `src/core/panel/panes.ts`
- A pane header stays visible and collapses its pane. The Repositories and Details headers show their buttons only while the pane is open, except what acts on every repo rather than on the list (the attention button and the refresh menu), which stays when it is collapsed. The panel header's buttons have the same size, spacing and borderless look as the pane header's. The panel header is two rows: the root name, then the source line, which is dim for a workspace and in `--c-warn` with a mark for anything else. Keep it to those two rows, with no buttons of the list or of every repo: a count of repos goes in the Repositories header, and a state that needs a person's attention goes there as one small count button (the attention button), not as a bordered chip. When the Repositories header is too narrow, the count shrinks to the shown number first, then the buttons fold into the More actions menu, lowest rank first (`src/core/panel/header-actions.ts`); the title may still be cut Do not scroll the panel as a whole, and give every new scroll container a `data-scroll` key so that a render keeps its position, both down and sideways
- The Repo pane is labeled `Details:` followed by the selected repo's path relative to the root. Color the path with `--c-info`, keep it visible when collapsed, and preserve its end when space is short. Its tooltip shows the absolute path
- The Commit pane is labeled `Commit:` followed by the first ten characters of the hash, in monospace and `--c-purple`. The tooltip shows the full hash, and the header stays the same when collapsed
- Pack information densely. Choose text sizes from `--text-*` and corner radii from `--radius*` in `src/panel/style.ts` (stylelint rejects other `font-size` and `border-radius` values). Use `--radius-pill` for chips and badges. When none fits, add a token instead of writing the value inline
- Choose colors by the meaning of the state: success `--c-ok`, warning `--c-warn`, info `--c-info`, danger `--c-danger`, conflict `--c-conflict`. Override the light values in `:root[data-theme='light']`
- The star of a bookmarked repo is `--c-repo-mark`, apart from the `--c-warn` star of a bookmarked path: the two bookmarks do different things
- Name the meaning of a state in `src/core/` with `SemanticStatus` (`src/core/status.ts`). Only the panel turns it into a class name, with `statusClass`
- Build surfaces and lines from Orca's `--orca-background` and `--orca-foreground` with `color-mix` (`--surface`, `--line`, `--hover`, `--sel`, `--dim`). They follow the theme automatically. Orca's `--orca-card`, `--orca-border` and `--orca-muted-foreground` are not used, so that there is one way to build them
- An ignored entry is `--dim`, in italics, with ⊘ in the column of the status letter. `--dim` alone is also the color of `.muted` notes, so the italics keep the two apart; no other color means "ignored"
- Make the background of a notice from its state color (`--bg-*`)
- Leave the accent (`--accent`) to Orca's `--orca-primary`. In the default theme it is black and white, so the panel looks like Orca's own UI. Do not pin it to a custom blue or similar
- Use `--radius` (6px) for corners, not Orca's `--orca-radius` (10px by default), which is too round for dense rows and small buttons
- A view that loads data tells loading, failure and empty apart. Hold the state in `Remote<T>` from `src/core/remote.ts` and render it with `remoteView`
  - Keep showing the previous content during a reload, so the view does not flicker
  - Show a failure of the first load inside the tab, and a failure of a reload in the header
- Show the result of an action in place. When it fails, say why in a sentence; never leave the panel silently doing nothing

## Interaction and accessibility

- Build icon-only buttons with `iconBtn` (`rowBtn` inside a row). The same description goes into `title` and `aria-label`
- Build a clickable row by passing `onclick` to `h`. It gets `role="button"`, `tabIndex`, and Enter and Space handling
- During tab reordering, highlight the hovered tab and show a vertical Tab drop marker at the insertion edge. Keep the tabs still until drop so the target does not move under the pointer
- Write tooltips with the `title` attribute. Orca's panels do not show the native `title`, so `src/dom/tooltip.ts` picks it up and displays it
- A splitter is a 1px `--line` line with a knob in the middle, and both turn `--accent` on hover. It has no tooltip, which would cover the panes before a drag; its name is only an `aria-label`

## Row buttons and context menus

For the file and folder rows of the Explorer, Bookmarks and Changes tabs.

- A new action on a file goes into the context menu. A button on the row is the exception
- A row button is for an action pressed often (stage, unstage, diff, discard) or for showing a state (the star of a bookmarked path)
- A file or folder row has at most four buttons (`tests/panel/row-button-limit.test.ts`). Move one into the menu before adding another
- Every action of a row button is also in the menu of that row
- The menu is separated into open, git, other, create and destroy, in that order (`src/core/panel/rowmenu.ts`). What cannot be undone comes last
- An item that does not apply to the row is left out, not dimmed

## List toolbar

The bar above a list (Explorer, Bookmarks, Changes) has three slots, in this order: the search box, the sort, and the View menu. A list of files in the Details without a bar of its own (a commit, a pull request) has the View menu alone.

- A button that changes the search itself (content search) goes inside the search box, at its end
- A switch that narrows or widens what the list shows goes into the View menu, checked while on. Do not add a button for it to the bar. The View button carries a dot while a switch differs from what it starts as
- A choice of how the list is drawn (flat or tree) is a switch of the View menu too, but it never marks the View button: the dot is for what narrows or changes the list
- An action that shows its state (the bookmark of the repo folder) is an item of the View menu, after a separator below the switches. A new action goes there, not on the bar
- Do not add a button to the bar. If one is truly needed, it goes after the View menu

## Graph toolbar and bar

The toolbar of the Graph has the branch selector, the search button and the View menu. The search box is a row under the toolbar, shown only on demand. Remotes is a switch of the View menu.

The Graph bar is the strip at the bottom of the graph frame, inside it. The state of the graph and what acts on the graph as a whole go there: now the end of history or the load more button on the left, and the colour schemes on the right.

- Do not add a button to the toolbar. A switch goes into the View menu
- A button of the bar shows what it is doing with the same busy state as the Refresh buttons (`iconBtn` with `progress`)

## Do / Don't

| Do | Don't |
|---|---|
| Write colors as tokens (`var(--c-ok)` and so on) | Write them directly, such as `color:#f00` (`tests/panel/style.test.ts` and `tests/repo/tokens.test.ts` fail) |
| When a new color is needed, add it to `:root` under a name that says what it means, and decide its light value too | Decide it by looking at the dark theme only |
| Add tooltips with the `title` attribute | Build a separate tooltip mechanism |
| When you add a screen for a new state, add a preview scenario (`tools/preview/fixtures.ts`) | Stop after looking at the happy path |
| Write a union that contains object types with one member per line (lint rule `local/multiline-union`) | Hold the state as a combination of several flags |

## Exceptions

- The line colors of the graph (`src/core/graph/layout.ts`) and the colors of the file icons (`src/core/fileicon/data.ts`) are not tokens, because the color itself is the data

## How to check

- For the look, capture dark and light with `nu tools/dev/preview.nu --shots <dir>` and look at them
- For a change that must not alter the look, confirm that `--styles` is identical before and after
- For a change that uses Orca's theme variables, check the real Orca as well as the preview (the values in `tools/preview/theme.ts` match Orca's default theme only for the variables the panel uses)
