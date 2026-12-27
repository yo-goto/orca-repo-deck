import { t } from '../core/i18n/i18n';

import { run } from './git';

export const system = {
  reveal: async (path: string): Promise<void> => {
    // Elsewhere `open` is missing or a different command.
    if (process.platform !== 'darwin') throw new Error(t('finderUnavailable'));
    await run('/usr/bin/open', ['-R', path], { timeout: 60_000 });
  },
  openWith: async (app: string, path: string): Promise<void> => {
    if (process.platform !== 'darwin') throw new Error(t('finderUnavailable'));
    await run('/usr/bin/open', ['-a', app, path], { timeout: 60_000 });
  },
  copy: async (text: string): Promise<void> => {
    if (process.platform !== 'darwin') throw new Error(t('copyUnavailable'));
    // The text goes in as an argument: the panel's iframe may not write the clipboard, and `pbcopy` needs stdin.
    await run(
      '/usr/bin/osascript',
      ['-e', 'on run argv', '-e', 'set the clipboard to (item 1 of argv)', '-e', 'end run', '--', text],
      { timeout: 60_000 },
    );
  },
  trash: async (path: string): Promise<void> => {
    await run('/usr/bin/trash', [path], { timeout: 60_000 });
  },
};
