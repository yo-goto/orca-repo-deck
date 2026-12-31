import { lstat } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { CopyPathInput, OpenOutcome, WriteOutcome } from '../../protocol/protocol';

import { commitVersions, diffVersions } from '../../core/git/args';
import { t } from '../../core/i18n/i18n';
import { agentRef, workspaceRelative } from '../../core/repo/explorer';
import { newEntryPath } from '../../core/repo/newentry';
import { appMarkers, appsFor, parseOpenApps, type OpenApp } from '../../core/repo/open-apps';
import { isHtml } from '../../core/repo/render';
import { errorMessage } from '../../core/unknown';

import { assertHash, assertRel, commitDiffArgs, diffArgs } from '../args';
import { cappedDiff, git } from '../git';
import { diffAssets } from '../images';
import { fsIO, io, operationOptions } from '../operations';
import { nativeDiff, renderedTab } from '../orca-cli';
import { assertInside } from '../paths';
import { showPreview } from '../preview';
import { system } from '../system';
import { findWorkspace, inWorkspace, pickActive, showWorkspace } from '../workspace';

import { agentTargets } from './agents';
import type { HandlerContext } from './context';

const copiedPath = (input: CopyPathInput, repo: string, relative: string): string | undefined => {
  switch (input.form) {
    case 'absolute':
      return join(repo, relative);
    case 'relative':
      return relative;
    case 'workspace':
      return workspaceRelative(input.workspacePath, join(repo, relative));
  }
};

const SHORT_HASH = 7;

export const registerOpening = ({ orca, registry }: HandlerContext): void => {
  const { assertRepo } = registry;

  const appsOffered = async (repo: string): Promise<readonly OpenApp[]> => {
    const apps = parseOpenApps(await orca.settings.get('openApps'));
    const present = new Set<string>();
    for (const marker of appMarkers(apps))
      if (await fsIO(() => lstat(join(repo, marker))).catch(() => undefined)) present.add(marker);
    return appsFor(apps, present);
  };

  registry.handle('app.list', async ({ path }) => {
    const repo = await assertRepo(path);
    return { apps: (await appsOffered(repo)).map(({ name }) => ({ name })) };
  });

  registry.handle('app.open', async ({ path, name }): Promise<WriteOutcome> => {
    const repo = await assertRepo(path);
    const app = (await appsOffered(repo)).find((a) => a.name === name);
    if (app === undefined) throw new Error('unknown app');
    try {
      await system.openWith(app.app, repo);
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
    return { ok: true };
  });

  registry.handle('file.open', async ({ repoPath, file }): Promise<OpenOutcome> => {
    await assertRepo(repoPath);
    assertRel(file);
    const m = await showWorkspace(orca, repoPath);
    if (!m) return { opened: false, reason: 'no-workspace' };
    await io(() =>
      orca.host.call(
        'editor.open',
        {
          workspaceId: m.ws.id,
          path: inWorkspace(m, file),
        },
        operationOptions(),
      ),
    );
    return { opened: true };
  });

  registry.handle('file.render', async ({ repoPath, file }): Promise<OpenOutcome> => {
    await assertRepo(repoPath);
    assertRel(file);
    if (!isHtml(file)) throw new Error('not an HTML file');
    // The page runs its scripts: never one that a link leads to outside the repository.
    await assertInside(repoPath, file);
    const m = await showWorkspace(orca, repoPath);
    if (!m) return { opened: false, reason: 'no-workspace' };
    return renderedTab(m.ws.id, join(repoPath, file));
  });

  let asked: { repoPath: string; file: string } | undefined;
  registry.handle('explorer.show', async ({ repoPath, file }) => {
    await assertRepo(repoPath);
    assertRel(file);
    asked = { repoPath, file };
    orca.panels.post('explorer.requested', {});
    return {};
  });

  registry.handle('explorer.take', () => {
    const target = asked;
    asked = undefined;
    return target ? { target } : {};
  });

  registry.handle('file.reveal', async ({ repoPath, file }): Promise<OpenOutcome> => {
    await assertRepo(repoPath);
    assertRel(file);
    const m = await showWorkspace(orca, repoPath);
    if (!m) return { opened: false, reason: 'no-workspace' };
    if (orca.host.has('commands.run')) {
      await io(() => orca.host.call('commands.run', { action: 'sidebar.explorer.toggle' }, operationOptions()));
    }
    await io(() =>
      orca.host.call(
        'editor.open',
        {
          workspaceId: m.ws.id,
          path: inWorkspace(m, file),
        },
        operationOptions(),
      ),
    );
    return { opened: true };
  });

  registry.handle('file.revealInFinder', async ({ path, file }): Promise<WriteOutcome> => {
    const repo = await assertRepo(path);
    let full: string = repo;
    if (file !== '') {
      const target = newEntryPath('', assertRel(file));
      if (!target.ok) throw new Error('invalid path');
      full = join(repo, target.value);
      if (!(await fsIO(() => lstat(full)).catch(() => undefined)))
        return { ok: false, error: t('trashMissing', { path: target.value }) };
      // The parent, not the target: a symlink is selected itself, never what it points to.
      await assertInside(repo, dirname(target.value));
    }
    try {
      await system.reveal(full);
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
    return { ok: true };
  });

  registry.handle('file.copyPath', async (input): Promise<WriteOutcome> => {
    const { path, file } = input;
    const repo = await assertRepo(path);
    let relative = '.';
    if (file !== '') {
      const target = newEntryPath('', assertRel(file));
      if (!target.ok) throw new Error('invalid path');
      relative = target.value;
    }
    const text = copiedPath(input, repo, relative);
    if (text === undefined) return { ok: false, error: t('copyOutsideWorkspace') };
    try {
      await system.copy(text);
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
    return { ok: true };
  });

  registry.handle('commit.copyHash', async ({ path, hash, form }): Promise<WriteOutcome> => {
    const repo = await assertRepo(path);
    const given = assertHash(hash);
    // `rev-parse` turns an abbreviation into the full hash; `cat-file -t` keeps trees, blobs and tags out.
    const full = (await git(repo, ['rev-parse', '--verify', '--quiet', given]).catch(() => '')).trim();
    const kind = full === '' ? '' : (await git(repo, ['cat-file', '-t', assertHash(full)]).catch(() => '')).trim();
    if (kind !== 'commit') return { ok: false, error: t('copyUnknownCommit') };
    try {
      await system.copy(form === 'full' ? full : full.slice(0, SHORT_HASH));
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
    return { ok: true };
  });

  registry.handle('repo.open', async ({ path }): Promise<OpenOutcome> => {
    await assertRepo(path);
    return (await showWorkspace(orca, path)) ? { opened: true } : { opened: false, reason: 'no-workspace' };
  });

  registry.handle(
    'file.diff.open',
    async ({ path, file, changeGroup, engine, hash, origFile }): Promise<OpenOutcome> => {
      const repo = await assertRepo(path);
      assertRel(file);
      const ws = await findWorkspace(orca, path);
      if (!ws) return { opened: false, reason: 'no-workspace' };
      if (hash !== undefined && hash !== '') {
        const capped = await cappedDiff(repo, commitDiffArgs(hash, file, origFile));
        const versions = commitVersions(assertHash(hash));
        const assets = await diffAssets(repo, { file, origFile, ...capped, versions });
        return showPreview(orca, {
          path: repo,
          m: ws,
          payload: {
            title: hash.slice(0, 10),
            file,
            revision: { hash, ...(origFile !== undefined && origFile !== '' && origFile !== file ? { origFile } : {}) },
            ...capped,
            ...assets,
          },
        });
      }
      if (engine === 'native' && (await nativeDiff(path, file, changeGroup)) === 'ok') return { opened: true };
      if (changeGroup === 'untracked') await assertInside(path, file);
      const capped = await cappedDiff(repo, diffArgs(file, changeGroup));
      const assets = await diffAssets(repo, { file, ...capped, versions: diffVersions(changeGroup) });
      return showPreview(orca, { path: repo, m: ws, payload: { title: changeGroup, file, ...capped, ...assets } });
    },
  );

  registry.handle('file.sendToAgent', async ({ repoPath, file, terminalId }) => {
    await assertRepo(repoPath);
    assertRel(file);
    if (!(await agentTargets(orca)).agents.some((a) => a.terminalId === terminalId)) throw new Error('agent not found');
    const active = await pickActive(orca).catch(() => undefined);
    const { accepted } = await io(() =>
      orca.host.call(
        'terminal.sendText',
        {
          terminalId,
          text: `${agentRef(active?.kind === 'found' ? active.ws.path : '', join(repoPath, file))} `,
        },
        operationOptions(),
      ),
    );
    return { accepted };
  });
};
