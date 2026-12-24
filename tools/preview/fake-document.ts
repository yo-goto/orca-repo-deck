import { SHOT_EDITORS } from './shot-fixtures';
import { applyTheme } from './theme';

const params = new URLSearchParams(location.search);
applyTheme(params.get('theme') !== 'light');

export const shotEditor = SHOT_EDITORS[(params.get('s') ?? 'shotDiff') as keyof typeof SHOT_EDITORS];

Object.assign(globalThis, {
  orca: {
    plugin: {
      request: async () => {
        throw new Error('The preview has no worker');
      },
    },
    document: {
      session: async () => ({ value: JSON.stringify(shotEditor.document), readOnly: true, onReplace: () => {} }),
    },
  },
});
