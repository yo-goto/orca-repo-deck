// The page of the figures: the words of the glossary around the shell the browser fills in.
import { escapeHtml } from './anatomy-layout.ts';
import { FIGURES, type Figure } from './anatomy-parts.ts';

/** The first sentence of each term under the Screen and Markers headings. */
export const screenTerms = (glossary: string): ReadonlyMap<string, string> => {
  const screen = glossary.slice(glossary.indexOf('\n## Screen'));
  return new Map(
    [...screen.matchAll(/^\*\*(.+)\*\*:\n(.+)$/gm)].map(([, term = '', text = '']) => [
      term,
      /^.*?\.(?=\s|$)/.exec(text)?.[0] ?? text,
    ]),
  );
};

const meaning = (s: string) => escapeHtml(s).replaceAll(/`([^`]+)`/g, '<code>$1</code>');

const section = (figure: Figure, terms: ReadonlyMap<string, string>): string =>
  [
    `<section>`,
    `<h2>${escapeHtml(figure.title)}</h2>`,
    '<div class="pair">',
    `<div class="canvas" data-figure="${figure.name}"></div>`,
    '<div class="parts"><div class="sticky">',
    '<table><thead><tr><th>#</th><th>Term</th><th>Meaning</th></tr></thead><tbody>',
    ...figure.parts.map(
      ({ term }, i) =>
        `<tr data-part="${i + 1}" tabindex="0" aria-pressed="false"><td>${i + 1}</td><td><strong>${term}</strong></td><td>${meaning(terms.get(term) ?? '')}</td></tr>`,
    ),
    '</tbody></table>',
    '</div></div>',
    '</div>',
    '</section>',
  ].join('\n');

// A figure is 508px wide, so the table gets what is left of this width after the margins and the gap.
const WIDE = 820;

const STYLE = `
body { margin:24px auto; padding:0 24px; box-sizing:border-box; max-width:760px; font:14px/1.5 system-ui, sans-serif; color:#222 }
.canvas { position:relative; overflow:hidden; background:#fff; margin:12px 0 }
.canvas iframe { position:absolute; border:0 }
.canvas svg { position:absolute; left:0; top:0 }
.failed { position:absolute; left:0; right:0; top:0; padding:8px; background:#b00020; color:#fff; z-index:1 }
/* The overlay lets the panel through, and only the outline and the number are pressed. */
.canvas svg { pointer-events:none }
.part { cursor:pointer }
/* A shape is pressed by the pointer and is not in the tab order, so the browser's ring would only trace its box. */
.part:focus { outline:none }
.part rect { pointer-events:stroke }
.part circle, .part text { pointer-events:all }
.part .ring { display:none }
.canvas.dim .part:not(.on) { opacity:.22 }
.part.on rect { stroke-width:4 }
.part.on polyline { stroke-width:2.5 }
.part.on .ring { display:inline }
table { border-collapse:collapse; width:100% }
tr[data-part] { cursor:pointer }
tr[data-part].on td { background:#ffe3f1 }
tr[data-part].on td:first-child { box-shadow:inset 4px 0 #ff2d95 }
tr[data-part]:focus-visible { outline:2px solid #2a6df4; outline-offset:-2px }
tr[aria-disabled="true"] { opacity:.5; cursor:not-allowed }
th, td { text-align:left; padding:4px 8px; border-bottom:1px solid #ddd; vertical-align:top }
/* Wide: the figure and its table side by side. The column is as tall as the figure, so the table has room to stay on screen. */
@media (min-width: ${WIDE}px) {
  body { max-width:1040px }
  .pair { display:flex; gap:24px; align-items:stretch }
  .canvas { flex:none }
  .parts { flex:1; min-width:0; margin-top:12px }
  .sticky { position:sticky; top:8px; max-height:calc(100vh - 16px); overflow:auto }
}
`;

export type PageInput = { readonly terms: ReadonlyMap<string, string>; readonly script: string };

/** The script goes into the page because Chrome does not load script files from file://. */
export const page = ({ terms, script }: PageInput): string =>
  `<!doctype html><html><head><meta charset="utf-8"><title>Anatomy of the panel</title><style>${STYLE}</style></head><body>
<h1>Anatomy of the panel</h1>
<p>Which part of the panel each word of GLOSSARY.md means. The panel is drawn live from the preview's made-up data.</p>
${FIGURES.map((f) => section(f, terms)).join('\n')}
<script>${script.replaceAll('</script', '<\\/script')}</script></body></html>
`;
