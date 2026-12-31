# How the rendered diff compares documents

How Rendered (the view of a Markdown, HTML or image diff) decides what to mark. For what the view shows and the settings that change it, see [Diff in features](features.md#diff).

## In short

Rendered does not compare the drawings. It compares the two versions of the file in steps, from the whole document down to the part that changed, and stops as soon as a step cannot give a trustworthy answer.

```mermaid
flowchart LR
  doc["Document<br/>(lines kept by git)"] --> blocks["Blocks<br/>heading, paragraph, table…"]
  blocks --> pairs["Paired blocks<br/>same · changed · removed · added"]
  pairs --> inside["Inside a changed block"]
  inside --> words["Words"]
  inside --> cells["Table cells"]
  inside --> leaves["Formula leaves"]
  inside --> parts["Diagram parts"]
```

- A block that cannot be compared more finely is marked whole. A mark on the whole block is always safe; a mark on a part is shown only when the part can be told with confidence.
- Marks are classes on the elements that were drawn (and `<mark>` around changed words). They never change the text or the order of the elements.
- Nothing is compared by looking at pixels.

## Step 1: the two versions

The diff of the file is read with the whole file as context, and the two versions are rebuilt from it. Git has already decided which lines stayed; Rendered uses that as its first anchor, so a block that git kept, and that reads the same, is never re-paired.

## Step 2: blocks

Each version is split into blocks: a heading, a paragraph, a list, a quote, a table, a code fence, a formula, a diagram, an image. Two blocks are the same when they show the same thing, not when they are written the same. A block has a key built from what it shows:

| Counts as a change | Does not count |
|---|---|
| a word, a link target, a checkbox, an image, a different `$` or `$$` | `**a**` and `__a__`, `*` and `-` for a list, a paragraph reflowed onto other lines |

A replaced image file changes the block that shows it, even when the Markdown around it is the same.

## Step 3: pairing blocks

1. A block of the old version is **anchored** to a block of the new version when git kept its first line, and both blocks have the same kind and the same key. Anchored pairs are `same`.
2. Between two anchors, the blocks left over are **paired by likeness**. Two blocks of the same kind are compared by the character bigrams of their text (Sørensen–Dice, after NFKC and lowercasing; bigrams need no word boundary, so Japanese works). A pair needs a likeness of at least 0.4. The pairs are chosen in order on both sides so that their likenesses add up to the most, which keeps an edited paragraph from pairing with a similar one far away.
3. A block that pairs with nothing is `removed` (old side only) or `added` (new side only). A pair that is not the same is `changed`.
4. When the blocks between two anchors would make over 40,000 candidate pairs, likeness is not measured: each block takes the next block of its kind.

```mermaid
flowchart TD
  b["Block of the old version"] --> a{"Git kept its first line,<br/>and the block there has the<br/>same kind and key?"}
  a -- yes --> same["same (anchor)"]
  a -- no --> gap["Left over between two anchors"]
  gap --> big{"Over 40,000<br/>candidate pairs?"}
  big -- yes --> order["Take the next block of its kind"]
  big -- no --> like{"Likeness 0.4 or more,<br/>same kind?"}
  like -- yes --> changed["changed (best in-order pairs)"]
  like -- no --> rm["removed / added"]
```

Rendered then folds what did not change: it keeps each changed block, one block around it and the heading above it.

## Step 4: inside a changed block

Only a `changed` pair is compared further. What is compared depends on the kind of block.

| Block | Unit | How | Marked whole instead when |
|---|---|---|---|
| Paragraph, quote, heading | Word | The text is cut into words (a Japanese-aware segmenter) and the two lists are matched by longest common subsequence. Changed runs of words get a mark, and marks close to each other are [joined](#joining-the-marks-of-words). | either side is over 2000 characters |
| List | Item, then word | The items of the two sides are paired as blocks are in steps 2 and 3: the ones that show the same, in order, are the fixed points, and those between them are paired by likeness (of their own text, without the lists nested in them). The words of each pair of changed items are compared as above, and a nested list is compared the same way. An item with no counterpart, or of a nested list with none, is marked whole. An item that changed in a way no word shows (a link target, a checkbox) gets a lighter mark as a whole. The folds and Unified use the same pairs. | an item is over 2000 characters (that item only, with the lighter mark); a list has over 2000 items |
| Table | Cell | Columns are matched by their headings, and by position where no heading matches. Rows both sides share are the fixed points; the cells of paired columns between them are compared. A row with no counterpart is marked whole. An inserted or removed column is marked whole and the cells beside it stay unmarked. A changed cell of 40 characters or more also gets its changed words marked, on top of a lighter mark of the whole cell. | the table has over 400 rows; word marks stop after the first 20,000 characters of such cells |
| Formula | Leaf (`mi`, `mn`, `mo`, `mtext`) | The leaves of the two drawings are matched in order. Changes are put on the left where they could stand in more than one place, so a sign stays with its term. | the two sides have different numbers of formulas, or a formula has over 2000 leaves; `mathHighlight` is `off` |
| Diagram | Part (see below) | The two sources are read by Pele and the models compared. | see below |
| Image | The file | The block is marked when the file differs. | — |

A changed block always carries a mark of its own, so when no finer mark is given the reader still sees which block changed. A code fence is compared by words like a paragraph.

### Joining the marks of words

Two versions of a rewritten sentence still share words such as `a`, `the` or `of`. Left unmarked, they would cut the mark into pieces. So the common words between two changes are marked with them when they are, together and without the blanks around them:

- no longer than the change before them, and no longer than the change after them (a change counts by its longer side), and
- at most 20 characters.

Joining makes the change longer, so the common words next to it are checked again until nothing more joins. The rule compares lengths in characters, not words, so it is the same for Japanese, and the same for a paragraph, a list item and a table cell. A small change stays precise: in `one X two Y three`, `two` is longer than the changes beside it and stays unmarked.

Word marks are kept even when most of the text changed. Blocks and items that have little in common are not paired in the first place (step 3), and once joined, the marks of a rewritten text are few and long.

## Diagrams

A diagram is not compared by its drawing. The source is parsed with Pele (`parse`), the two models are compared, and the result is written back onto the drawn SVG by `data-id` or by position. What is compared depends on the kind of diagram:

| Diagram | Parts | Matched by | Notes |
|---|---|---|---|
| flowchart | nodes, edges, edge labels | id | A node or edge is marked when it is added, removed, or its text or type changed. An edge id is built from its two ends, so moving an edge to another node is a removal and an addition. |
| sequence | participants (box, figure, lifeline), messages, notes, the header of a block (`loop`, `alt` and its `else`, `opt`, `par`, `critical`, `break`) | participants by name; messages, notes and block headers as a list | Messages are matched as a list of their contents, never by id: the id counts the statements, so a message inserted in the middle would otherwise mark every message after it. The outline of a block is not marked, its header is. |
| ER | entities, attribute rows, relationships (line and label) | entities by name; rows by position within an entity; relationships as a list | An entity that is added, removed or renamed is marked whole. A changed attribute marks its row only. A relationship is told by its position in the source, which is the end of the id of its drawing. The marks of its cardinality take the colour of its line. |

```mermaid
flowchart TD
  start["Diagram of a changed block"] --> off{"diagramHighlight<br/>on?"}
  off -- no --> whole
  off -- yes --> same{"Same number of<br/>diagrams on both sides?"}
  same -- no --> whole
  same -- yes --> kind{"Both parse, and are a<br/>flowchart, sequence or ER<br/>of the same kind?"}
  kind -- no --> whole
  kind -- yes --> size{"200 parts or fewer<br/>on each side?"}
  size -- no --> whole
  size -- yes --> parts["Mark the changed parts"]
  whole["Mark the whole block"]
```

A diagram is marked **whole** instead when:

- `diagramHighlight` is `off`;
- it is of another kind (class, state, …), or the kinds of the two sides differ;
- Pele cannot parse either side;
- the block has a different number of diagrams on the two sides (diagrams stand for each other in order);
- a side has over 200 parts (nodes and edges, participants, messages and notes, or entities and relationships).

## What is never done

- No pixel comparison, and no comparison of the HTML that Rendered produced.
- No marks on the text of a diagram node or label by character: the part is marked, not the letters of its label.
- No marks inside a drawing (a diagram or a formula) from the word step: a `<mark>` cannot sit in an SVG or MathML, so those have their own steps.
- No guess: a difference that cannot be placed (a part with no id on the other side, a table whose columns cannot be matched) falls back to a larger mark rather than to a wrong smaller one.

## HTML pages

An HTML file is compared as a tree of elements instead of blocks, and the pages are drawn side by side with the elements outlined (red before, green after). Nothing is folded.

- Each element has a key made of its tag, its attributes and its children. Equal keys are equal subtrees.
- The siblings are matched from both ends first, then by the longest common subsequence of equal subtrees in the middle. Runs of over 300 siblings are not searched: they are paired in order.
- Between the matched siblings, those that are alike are paired as in step 3 and compared again one level down; the rest are `removed` or `added`.
- A run of text cannot be marked by itself, so the element around it is outlined.

## Images

A changed image file is shown as two pictures. The same file used inside a document is a block like any other (see step 2).

## Keeping it honest

The behaviour above is held by tests, and the limits are constants you can read:

| Limit | Value | Where |
|---|---|---|
| Characters compared by words | 2000 | `MAX_HIGHLIGHT_LENGTH` in `src/core/diff/words.ts` |
| Common characters joined with the changes around them | 20 | `MAX_JOINED_GAP` |
| Cell length that also gets word marks | 40 | `MIN_CELL_WORDS_LENGTH` |
| Characters of table cells compared by words | 20,000 | `MAX_TABLE_WORDS_LENGTH` |
| Rows of a table compared | 400 | `MAX_HIGHLIGHT_ROWS` |
| Diagram parts compared | 200 | `MAX_DIAGRAM_PARTS` in `src/core/diff/diagram.ts` |
| Likeness needed to pair two blocks | 0.4 | `MIN_SIMILARITY` in `src/core/diff/blocks.ts` |
| Pairs measured before pairing in order | 40,000 | `MAX_CANDIDATES` |
| HTML siblings searched | 300 | `MAX_SEARCHED` in `src/core/diff/html.ts` |

Pele's drawing classes (`.pele-*`) and `data-id` are not a published contract, so the version of `pele` is pinned and `tests/core/diagram-model.test.ts` fails when the shape of its model or of its drawing changes.
