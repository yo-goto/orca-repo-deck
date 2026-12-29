import { delimiter } from 'node:path';

import type { WriteOutcome, RevocationsOutcome, RevokeOutcome } from '../../protocol/protocol';

import { appendTrustedDir, insideAny } from '../../core/git/safety';
import { errorMessage } from '../../core/unknown';

import { checkOperation } from '../operations';
import { readRevocations, trustedRoots, trustTarget } from '../scan';
import { pickActive } from '../workspace';

import type { HandlerContext } from './context';

export const registerRepos = ({ orca, registry, updateStatusBar }: HandlerContext): void => {
  const { assertRepo } = registry;

  registry.handle('repos.list', async (input) => {
    const t0 = Date.now();
    const defer = input?.defer === true;
    const found = defer ? await registry.list() : { ...(await registry.scan()), pending: [] };
    const { root, source, workspacePath, workspaceId, blocked, repos, skipped, pending } = found;
    if (!defer) void updateStatusBar(repos);
    const id = workspaceId === undefined ? {} : { workspaceId };
    return { root, source, workspacePath, ...id, blocked, repos, skipped, pending, tookMs: Date.now() - t0 };
  });

  registry.handle('statusBar.refresh', async () => {
    await updateStatusBar(registry.lastScan());
    return {};
  });

  registry.handle('repos.rescan', async ({ folder }) => {
    const { repos, skipped, all } = await registry.rescan(folder);
    void updateStatusBar(all);
    return { repos, skipped };
  });

  registry.handle('workspace.active', async () => {
    const pick = await pickActive(orca);
    return pick.kind === 'found' ? { workspaceId: pick.ws.id } : {};
  });

  registry.handle('repo.statuses', async ({ paths }) => {
    const read = await Promise.all(
      paths.map(async (path) => {
        try {
          return [(await registry.reread(await assertRepo(path))).status];
        } catch {
          return [];
        }
      }),
    );
    checkOperation();
    return { statuses: read.flat() };
  });

  registry.handle('repo.status', async ({ path }) => {
    const repo = await assertRepo(path);
    const { status, repos } = await registry.reread(repo);
    void updateStatusBar(repos);
    return status;
  });

  registry.handle('repo.worktrees', async ({ path }) => {
    const repo = await assertRepo(path);
    const { added, removed, skipped, all } = await registry.rereadWorktrees(repo);
    void updateStatusBar(all);
    return { added, removed, skipped };
  });

  registry.handle('trust.add', async ({ path, restore }): Promise<WriteOutcome> => {
    try {
      return await registry.mutate(async () => {
        if (restore) {
          await registry.restore(restore);
          return { ok: true };
        }
        const dir = await trustTarget(path);
        if (!insideAny(dir, await trustedRoots(orca))) {
          const dirs = await orca.settings.get('trustedDirs');
          const raw = typeof dirs === 'string' ? dirs : '';
          await orca.settings.set('trustedDirs', appendTrustedDir(raw, dir, delimiter));
        }
        return { ok: true };
      });
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
  });

  registry.handle('trust.revocations', async (): Promise<RevocationsOutcome> => {
    try {
      return { ok: true, rules: await readRevocations(orca) };
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
  });

  registry.handle('trust.revoke', async ({ path, scope }): Promise<RevokeOutcome> => {
    try {
      const paths = await registry.mutate(() => registry.revoke(path, scope));
      void updateStatusBar();
      return { ok: true, paths };
    } catch (e) {
      void updateStatusBar();
      return { ok: false, error: errorMessage(e) };
    }
  });
};
