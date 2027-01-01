// An outline reaches the right edge: unlike a box that is wider than the block, it does not add to what the block scrolls (a box-shadow is not drawn on cells of a collapsed table).
// The change band of one row or item: the colour of the row, and a line at the left edge of the block with the colour reaching both edges.
// Unified draws it on the rows of its merged drawing, Split on those of the two drawings, each for its own attribute.
export const bandRules = (scope: string, attr: string): string => `
${scope} [${attr}=del] { background:var(--diff-del-bg) }
${scope} [${attr}=add] { background:var(--diff-add-bg) }
${scope} td { position:relative }
${scope} th { position:relative }
${scope} tr[${attr}] > :first-child::before { content:''; position:absolute; top:-1px; bottom:-1px; right:100%; width:9px }
${scope} tr[${attr}=del] > :first-child::before { background:var(--diff-del-bg); box-shadow:inset 3px 0 0 var(--diff-del) }
${scope} tr[${attr}=add] > :first-child::before { background:var(--diff-add-bg); box-shadow:inset 3px 0 0 var(--diff-add) }
${scope} tr[${attr}] > :last-child { clip-path:inset(-1px -2000px -1px 0) }
${scope} tr[${attr}=del] > :last-child { outline:2000px solid var(--diff-del-bg) }
${scope} tr[${attr}=add] > :last-child { outline:2000px solid var(--diff-add-bg) }
${scope} li { --md-indent:40px }
${scope} li li { --md-indent:80px }
${scope} li li li { --md-indent:120px }
${scope} li li li li { --md-indent:160px }
${scope} li[${attr}=del], ${scope} li[${attr}=add] { margin-left:calc(-1 * var(--md-indent) - 8px); padding-left:calc(var(--md-indent) + 8px) }
${scope} li[${attr}=del] { box-shadow:inset 3px 0 0 var(--diff-del) }
${scope} li[${attr}=add] { box-shadow:inset 3px 0 0 var(--diff-add) }`;
