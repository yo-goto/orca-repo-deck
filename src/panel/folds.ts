import { otherFolds, type Fold } from '../core/repo/folds';

import { saveView } from './persist';
import { closing, type RowActions } from './row-menu';
import { dispatch, t } from './state';

const fold = (folds: readonly Fold[], open: boolean): void => {
  dispatch({ type: 'folds', folds, open });
  saveView();
};

/** The fold items of a folder; `siblings` holds what each sibling folder contains, itself included. */
export const foldActions = (own: readonly Fold[], siblings: readonly (readonly Fold[])[]): RowActions => {
  const others = otherFolds(own, siblings);
  return {
    'expand-all': closing({ label: t('menuExpandAll') }, () => fold(own, true)),
    'collapse-all': closing({ label: t('menuCollapseAll') }, () => fold(own, false)),
    'collapse-siblings':
      others.length === 0 ? undefined : closing({ label: t('menuCollapseSiblings') }, () => fold(others, false)),
  };
};
