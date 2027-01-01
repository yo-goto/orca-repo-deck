import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';

import { GRAPH_SCHEMES, GRAPH_SCHEME_LABELS } from '../../src/core/graph/palette';

type Manifest = {
  description: string;
  screenshots: { alt: string }[];
  contributes: {
    settings: { key: string; enum?: string[]; enumLabels?: string[]; default?: string }[];
    customEditors: { id: string; icon?: string; priority?: string; extensions: string[]; filenames?: string[] }[];
  };
};

const manifest: Manifest = JSON.parse(readFileSync(new URL('../../orca-plugin.json', import.meta.url), 'utf8'));

test('the manifest offers no language setting, because the panel is English only', () => {
  assert.equal(
    manifest.contributes.settings.some((s) => s.key === 'language'),
    false,
  );
});

// `default` would take files such as `.rs` away from Source.
// Orca refuses to load the whole plugin over this limit.
test('manifest: a custom editor lists no more extensions than Orca accepts', () => {
  for (const { id, extensions } of manifest.contributes.customEditors) assert.ok(extensions.length <= 32, id);
});

// A catalog drops an editor whose list is longer than this, and then refuses the whole release.
test('manifest: the file list of a custom editor fits the catalog summary', () => {
  for (const { id, extensions, filenames = [] } of manifest.contributes.customEditors) {
    assert.ok([...extensions, ...filenames].join(', ').length <= 160, id);
  }
});

// The catalog search matches the name and the description, not the keywords or the README.
test('manifest: the description contains "multi-repo", which the catalog search looks for', () => {
  assert.ok(manifest.description.includes('multi-repo'));
});

test('package.json: the description is the one of the manifest', () => {
  const pkg: { description: string } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.description, manifest.description);
});

// Orca refuses to load the whole plugin over this limit.
test('manifest: the alt text of a screenshot is at most 160 characters', () => {
  for (const [i, { alt }] of manifest.screenshots.entries())
    assert.ok(alt.length <= 160, `screenshots[${i}]: ${alt.length}`);
});

test('the diff view of a source file is only offered beside Source', () => {
  const views = manifest.contributes.customEditors.filter((e) => e.id.startsWith('filediff'));
  assert.deepEqual(
    views.map((e) => e.priority),
    ['option', 'option'],
  );
});

// Without its own icon, Orca draws the square plugin icon on the editor tab.
test('the diff editor tab has its own PNG icon with transparent corners', () => {
  const icon = manifest.contributes.customEditors.find((e) => e.id === 'gitdiff')?.icon;
  assert.equal(icon, 'assets/tab-icon.png');
  const png = readFileSync(new URL(`../../${icon}`, import.meta.url));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  // IHDR colour type 6 is RGBA.
  assert.equal(png[25], 6);
});

test('manifest: the panel is kept while hidden, on an Orca that can keep it', () => {
  const raw = JSON.parse(readFileSync(new URL('../../orca-plugin.json', import.meta.url), 'utf8'));
  assert.deepEqual(
    raw.contributes.panels.map((p: { whenHidden?: string }) => p.whenHidden),
    ['keep'],
  );
  assert.equal(raw.engines.orca, '>=1.4.291');
});

// Orca runs the TypeScript entries directly. Without "type": "module" Node warns about the
// package type on every load, and the plugin settings screen shows it in the error log.
test('package.json: declares "type": "module" so Node does not warn about the module type', () => {
  const pkg: { type?: string } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.type, 'module');
});

test('graph palette: the plugin manifest setting lists every scheme, with the default scheme as its default', () => {
  const setting = manifest.contributes.settings.find((s) => s.key === 'graphScheme');
  assert.deepEqual(setting?.enum, [...GRAPH_SCHEMES]);
  assert.equal(setting?.enumLabels?.length, GRAPH_SCHEMES.length);
  assert.equal(setting?.default, 'default');
});

test('graph palette: the names in the Graph colours menu are the labels of the manifest setting', () => {
  const setting = manifest.contributes.settings.find((s) => s.key === 'graphScheme');
  assert.deepEqual(
    setting?.enumLabels,
    GRAPH_SCHEMES.map((s) => GRAPH_SCHEME_LABELS[s]),
  );
});
