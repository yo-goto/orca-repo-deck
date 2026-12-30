// The page of the figures: the words of the glossary around the shell the browser fills in.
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

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const meaning = (s: string) => escape(s).replaceAll(/`([^`]+)`/g, '<code>$1</code>');

const section = (figure: Figure, terms: ReadonlyMap<string, string>): string =>
  [
    `<section>`,
    `<h2>${escape(figure.title)}</h2>`,
    `<div class="canvas" data-figure="${figure.name}"></div>`,
    '<table><thead><tr><th>#</th><th>Term</th><th>Meaning</th></tr></thead><tbody>',
    ...figure.parts.map(
      ({ term }, i) =>
        `<tr><td>${i + 1}</td><td><strong>${term}</strong></td><td>${meaning(terms.get(term) ?? '')}</td></tr>`,
    ),
    '</tbody></table>',
    '</section>',
  ].join('\n');

const STYLE = `
body { margin:24px auto; max-width:760px; font:14px/1.5 system-ui, sans-serif; color:#222 }
.canvas { position:relative; overflow:hidden; background:#fff; margin:12px 0 }
.canvas iframe { position:absolute; border:0 }
.canvas svg { position:absolute; left:0; top:0 }
.failed { position:absolute; left:0; right:0; top:0; padding:8px; background:#b00020; color:#fff; z-index:1 }
table { border-collapse:collapse; width:100% }
th, td { text-align:left; padding:4px 8px; border-bottom:1px solid #ddd; vertical-align:top }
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
