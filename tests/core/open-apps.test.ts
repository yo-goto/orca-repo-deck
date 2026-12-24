import assert from 'node:assert/strict';
import { test } from 'vitest';

import { PRESET_APPS, appMarkers, appsFor, parseOpenApps } from '../../src/core/repo/open-apps';

const names = (list: readonly { name: string }[]): string[] => list.map((a) => a.name);

test('open apps: an empty setting gives the presets', () => {
  assert.deepEqual(parseOpenApps(''), PRESET_APPS);
  assert.deepEqual(names(PRESET_APPS), ['Obsidian', 'VS Code']);
});

test('open apps: a JSON list replaces the presets', () => {
  const apps = parseOpenApps('[{"name":"Zed","app":"Zed"},{"name":"Vault","app":"Obsidian","when":".obsidian"}]');
  assert.deepEqual(apps, [
    { name: 'Zed', app: 'Zed' },
    { name: 'Vault', app: 'Obsidian', when: '.obsidian' },
  ]);
});

test('open apps: broken JSON and entries without a name or an app are dropped', () => {
  assert.deepEqual(parseOpenApps('{nope'), []);
  assert.deepEqual(parseOpenApps('{"name":"x","app":"y"}'), []);
  assert.deepEqual(parseOpenApps('[{"name":"","app":"A"},{"name":"B"},{"app":"C"},1,null,{"name":"D","app":"D"}]'), [
    { name: 'D', app: 'D' },
  ]);
});

test('open apps: an app name that could be read as an option is dropped', () => {
  assert.deepEqual(parseOpenApps('[{"name":"x","app":"-n"},{"name":"y","app":"Y","when":"../x"}]'), []);
});

test('open apps: the apps whose marker exists come first, those whose marker is missing are left out', () => {
  const apps = [
    { name: 'Code', app: 'Visual Studio Code' },
    { name: 'Vault', app: 'Obsidian', when: '.obsidian' },
    { name: 'Docs', app: 'Docs', when: 'docs.marker' },
  ];
  assert.deepEqual(names(appsFor(apps, new Set(['.obsidian']))), ['Vault', 'Code']);
  assert.deepEqual(names(appsFor(apps, new Set())), ['Code']);
});

test('open apps: the markers to look for are the distinct `when` values', () => {
  assert.deepEqual(
    appMarkers([
      { name: 'a', app: 'a', when: '.x' },
      { name: 'b', app: 'b', when: '.x' },
      { name: 'c', app: 'c' },
    ]),
    ['.x'],
  );
});
