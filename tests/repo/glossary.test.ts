// New names and texts on screen must not use the aliases that GLOSSARY.md lists under `_Avoid_`.
// Read: declared identifiers, CSS class names, the English dictionary and the manifest. Never comments.
// The values a definition enumerates must also match the code.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { test } from 'vitest';

import type { ChangeGroup } from '../../src/protocol/protocol';

import { DICTIONARY, type Key } from '../../src/core/i18n/i18n';
import { TABS, type Tab } from '../../src/core/panel/prefs';
import type { SemanticStatus } from '../../src/core/status';

const ROOT = join(import.meta.dirname, '..', '..');
const SRC = join(ROOT, 'src');
const LAYERS = ['core', 'protocol', 'worker', 'panel', 'editor', 'dom'];

// Each of these is also how the glossary's own concept is called, so a name alone cannot tell them apart.
const UNCHECKED = [
  'hidden', // a Hidden repo, which a Skipped repo must not be called
  'skipped', // a Skipped repo, which a Hidden repo must not be called
  'chip', // a Summary chip, which a Count pill must not be called
  'pill', // a Count pill, which a Summary chip must not be called
];

// Names that use an alias in another sense. Add one only when it does not mean the glossary's concept.
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  // grouping in general, and the repos that share a branch
  group: ['groupBy', 'groups', 'groupKey', 'BranchGroup', 'branchGroups'],
  // the elements of any collection
  item: ['item', 'items', 'withItem'],
  // a file or folder on disk, a record of git config or of the worktree list
  entry: [
    'entry',
    'entries',
    'Entry',
    'entryKind',
    'FileEntry',
    'ConfigEntry',
    'WorktreeEntry',
    'NewEntry',
    'newEntryPath',
    'entryMenu',
    'addEntryBtn',
  ],
  // the contents of a commit, the <details> element, the reason a repo was skipped
  detail: ['detail', 'details', 'CommitDetail', 'viewCommitDetail'],
  // why the root cannot be scanned
  blocked: ['blocked'],
  // the exit code of a process
  code: ['code'],
};

const words = (name: string): string[] =>
  name
    .split(/[._$-]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());

const forms = (word: string): string[] => [word, `${word}s`, `${word}es`, word.replace(/y$/, 'ies')];

/** Positions in `ws` where `phrase` starts; its last word may be plural. */
const found = (ws: readonly string[], phrase: readonly string[]): number[] =>
  ws.flatMap((_, at) =>
    phrase.every((w, i) => (i === phrase.length - 1 ? forms(w).includes(ws[at + i] ?? '') : ws[at + i] === w))
      ? [at]
      : [],
  );

type Glossary = { readonly terms: readonly string[][]; readonly aliases: readonly string[] };

const parseGlossary = (text: string): Glossary => ({
  terms: [...text.matchAll(/^\*\*(.+)\*\*:$/gm)].map((m) => words(m[1]!.replaceAll(' ', '-'))),
  aliases: [...new Set([...text.matchAll(/^_Avoid_: (.+)$/gm)].flatMap((m) => m[1]!.split(', ')))],
});

/** The aliases the words use, except where every word of the alias is part of one of the glossary's own terms. */
const aliasesAmong = (ws: readonly string[], { terms, aliases }: Glossary): string[] => {
  const inTerm = new Set(terms.flatMap((term) => found(ws, term).flatMap((at) => term.map((_, i) => at + i))));
  return aliases.filter((alias) => {
    const phrase = alias.split(' ');
    return !UNCHECKED.includes(alias) && found(ws, phrase).some((at) => phrase.some((_, i) => !inTerm.has(at + i)));
  });
};

const aliasesIn = (name: string, g: Glossary): string[] => aliasesAmong(words(name), g);

// A phrase does not run across punctuation, and a {placeholder} is not a word of the text.
const aliasesInText = (text: string, g: Glossary): string[] => [
  ...new Set(
    text.split(/\{\w+\}|[.,:;!?()"“”]/).flatMap((part) =>
      aliasesAmong(
        part
          .toLowerCase()
          .split(/[^a-z]+/)
          .filter(Boolean),
        g,
      ),
    ),
  ),
];

const isDeclaration = (node: ts.Node): node is ts.NamedDeclaration =>
  ts.isVariableDeclaration(node) ||
  ts.isFunctionDeclaration(node) ||
  ts.isParameter(node) ||
  ts.isBindingElement(node) ||
  ts.isTypeAliasDeclaration(node) ||
  ts.isTypeParameterDeclaration(node) ||
  ts.isPropertySignature(node);

/** Declared identifiers, and the classes (as `.name`) of the stylesheets held in `*STYLE` and `*CSS` constants. */
const namesIn = (file: string, text: string): string[] => {
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (isDeclaration(node) && node.name && ts.isIdentifier(node.name)) names.push(node.name.text);
    if (ts.isVariableDeclaration(node) && /(STYLE|CSS)$/.test(node.name.getText())) {
      const css = node.initializer?.getText().replace(/\/\*[\s\S]*?\*\//g, '') ?? '';
      names.push(...[...css.matchAll(/\.[a-zA-Z][\w-]*/g)].map((m) => m[0]));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true));
  return [...new Set(names)];
};

const glossaryText = readFileSync(join(ROOT, 'GLOSSARY.md'), 'utf8');
const glossary = parseGlossary(glossaryText);

/** The values the definition of `term` lists in the part that `pattern` captures. */
const listedIn = (term: string, pattern: RegExp): string[] => {
  const definition = new RegExp(`^\\*\\*${term}\\*\\*:\n(.+)$`, 'm').exec(glossaryText)?.[1] ?? '';
  return (pattern.exec(definition)?.[1]?.split(/, | or /) ?? []).sort();
};

const TAB_LABELS: Readonly<Record<Tab, Key>> = {
  explorer: 'tabExplorer',
  bookmarks: 'tabBookmarks',
  changes: 'tabChanges',
  branches: 'tabBranches',
  graph: 'tabGraph',
  pr: 'tabPr',
};

const STATUS_WORDS: Readonly<Record<SemanticStatus, string>> = {
  ok: 'success',
  warn: 'warning',
  info: 'information',
  danger: 'danger',
  conflict: 'conflict',
  retyped: 'retyped',
};

const CHANGE_GROUP_WORDS: Readonly<Record<ChangeGroup, string>> = {
  staged: 'staged',
  unstaged: 'unstaged',
  untracked: 'untracked',
  conflict: 'conflict',
};

const declared = LAYERS.flatMap((layer) =>
  readdirSync(join(SRC, layer), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) => {
      const file = `${layer}/${f}`;
      return namesIn(file, readFileSync(join(SRC, file), 'utf8')).map((name) => ({ file, name }));
    }),
);

const violations = (names: typeof declared): string[] =>
  names.flatMap(({ file, name }) =>
    aliasesIn(name, glossary)
      .filter((alias) => ALLOWED[alias]?.includes(name) !== true)
      .map((alias) => `${file}: ${name} (avoid "${alias}")`),
  );

type Text = { readonly at: string; readonly text: string };

const SHOWN_FIELDS = ['title', 'description', 'text', 'enumLabels', 'alt', 'caption'];

/** The strings of the manifest that Orca shows, each at a path that names array items by their key or id. */
const manifestTexts = (value: unknown, at: string, shown = false): Text[] => {
  if (typeof value === 'string') return shown ? [{ at, text: value }] : [];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([field, child]) => {
    const { key, id } = (typeof child === 'object' && child !== null ? child : {}) as { key?: string; id?: string };
    return manifestTexts(child, `${at}.${key ?? id ?? field}`, shown || SHOWN_FIELDS.includes(field));
  });
};

const screenTexts: readonly Text[] = [
  ...Object.entries(DICTIONARY).map(([key, text]) => ({ at: `i18n.${key}`, text })),
  ...manifestTexts(JSON.parse(readFileSync(join(ROOT, 'orca-plugin.json'), 'utf8')), 'manifest'),
];

// Texts that use an alias in another sense, by where they are. Add one only when it does not mean the glossary's concept.
const ALLOWED_TEXT: Readonly<Record<string, readonly string[]>> = {
  // the label of the Repo pane
  detail: ['i18n.showInDetails', 'i18n.paneDetails'],
  // the depth of folders
  level: [
    'manifest.contributes.settings.autoTrustWorkspace.enumLabels.2',
    'manifest.contributes.settings.scanDepth.description',
  ],
  // the verb
  group: ['manifest.contributes.settings.changesLayout.description'],
  // VS Code
  code: [
    'manifest.contributes.settings.changesLayout.description',
    'manifest.contributes.settings.changesLayout.enumLabels.0',
  ],
  // a folder name in an example path
  package: ['manifest.contributes.settings.bookmarkPathDisplay.enumLabels.1'],
};

const textViolations = (texts: readonly Text[]): string[] =>
  texts.flatMap(({ at, text }) =>
    aliasesInText(text, glossary)
      .filter((alias) => ALLOWED_TEXT[alias]?.includes(at) !== true)
      .map((alias) => `${at}: "${text}" (avoid "${alias}")`),
  );

const violationsIn = (source: string): string[] =>
  violations(namesIn('panel/x.ts', source).map((name) => ({ file: 'panel/x.ts', name })));

test('no identifier or class name uses an alias the glossary avoids', () => {
  assert.deepEqual(violations(declared), []);
});

test('no text on screen uses an alias the glossary avoids', () => {
  assert.deepEqual(textViolations(screenTexts), []);
});

test('the glossary is read', () => {
  assert.ok(glossary.terms.length > 20);
  assert.ok(glossary.aliases.includes('note') && glossary.aliases.includes('group folder'));
});

test('every allowed and unchecked entry is still needed', () => {
  const stale = Object.entries(ALLOWED).flatMap(([alias, names]) =>
    names.filter((n) => !declared.some((d) => d.name === n && aliasesIn(n, glossary).includes(alias))),
  );
  assert.deepEqual(stale, []);
  const staleText = Object.entries(ALLOWED_TEXT).flatMap(([alias, places]) =>
    places.filter(
      (p) => !screenTexts.some(({ at, text }) => at === p && aliasesInText(text, glossary).includes(alias)),
    ),
  );
  assert.deepEqual(staleText, []);
  assert.deepEqual(
    UNCHECKED.filter((alias) => !glossary.aliases.includes(alias)),
    [],
  );
});

test('the check rejects an alias in each kind of name', () => {
  const rejected = (source: string, name: string): void => {
    assert.match(violationsIn(source).join('\n'), new RegExp(`: ${name.replace('.', '\\.')} \\(`), source);
  };
  rejected('const groupName = 1;', 'groupName');
  rejected('type FileGroup = string;', 'FileGroup');
  rejected('type A = { readonly note: string };', 'note');
  rejected('const f = (repoBadges: string) => repoBadges;', 'repoBadges');
  rejected('function screenEntries() {}', 'screenEntries');
  rejected('const pinnedRepos = 1;', 'pinnedRepos');
  rejected('const NOTE_MS = 1;', 'NOTE_MS');
  rejected('export const STYLE = `.item:hover { color:red }`;', '.item');
  rejected('export const DIFF_CSS = `.hdr .ref-chip { color:red }`;', '.ref-chip');
});

test('the check leaves glossary terms, comments and text alone', () => {
  const source = [
    '// a note about the group',
    "const label = 'note: group';",
    'const changeGroups = 1;',
    'const statusLetter = 2;',
    'export const STYLE = `.menu-item { color:red } /* .note */`;',
  ].join('\n');
  assert.deepEqual(violationsIn(source), []);
});

test('the check rejects an alias in each kind of screen text', () => {
  const manifest = {
    description: 'a sidebar',
    contributes: { settings: [{ key: 'k', title: 'Pinned repos', enumLabels: ['No badge'], default: 'note' }] },
  };
  assert.deepEqual(
    textViolations([{ at: 'i18n.x', text: 'Delete worktree…' }, ...manifestTexts(manifest, 'manifest')]),
    [
      'i18n.x: "Delete worktree…" (avoid "delete worktree")',
      'manifest.description: "a sidebar" (avoid "sidebar")',
      'manifest.contributes.settings.k.title: "Pinned repos" (avoid "pinned repo")',
      'manifest.contributes.settings.k.enumLabels.0: "No badge" (avoid "badge")',
    ],
  );
});

test('the check leaves glossary terms, placeholders and phrases split by punctuation alone', () => {
  assert.deepEqual(textViolations([{ at: 'i18n.x', text: 'Menu item of {group}: delete. Worktree kept' }]), []);
});

test('the Tab definition lists every tab', () => {
  assert.deepEqual(listedIn('Tab', /: (.+?)\./), TABS.map((tab) => DICTIONARY[TAB_LABELS[tab]]).sort());
});

test('the Status definition lists every semantic status', () => {
  assert.deepEqual(listedIn('Status', /\((.+?)\)/), Object.values(STATUS_WORDS).sort());
});

test('the Change group definition lists every change group', () => {
  assert.deepEqual(listedIn('Change group', /: (.+?)\./), Object.values(CHANGE_GROUP_WORDS).sort());
});
