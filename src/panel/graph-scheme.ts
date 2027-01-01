import { parseGraphScheme } from '../core/graph/palette';

import { dispatch } from './state';

/** Takes the scheme the setting holds now: the one source for the Settings screen and the menu of the Graph tab. */
export const syncGraphScheme = async (): Promise<void> => {
  dispatch({ type: 'graphScheme', scheme: parseGraphScheme(await orca.settings.get('graphScheme')) });
};
