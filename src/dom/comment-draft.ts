import { t } from '../core/i18n/i18n';
// The box that opens under the lines selected for a comment. Nothing is sent from it yet.
import { draftTarget, type CommentTarget } from '../core/pr-comment-target';

export const COMMENT_DRAFT_CSS = `
.comment-draft { margin:4px 6px; border:1px solid var(--diff-line-strong); border-radius:6px; white-space:normal;
  font:12.5px/1.5 system-ui, sans-serif; text-align:left; background:var(--orca-background); color:var(--orca-foreground) }
.comment-draft-label { padding:4px 10px; opacity:.6 }
.comment-draft textarea { display:block; box-sizing:border-box; width:100%; min-height:5em; padding:6px 10px; border:0;
  border-top:1px solid var(--diff-line); border-radius:0 0 6px 6px; resize:vertical; font:inherit;
  background:transparent; color:inherit }
`;

const labelOf = ({ side, line, startLine }: CommentTarget): string => {
  const key =
    startLine === undefined
      ? side === 'old'
        ? 'commentDraftOldLine'
        : 'commentDraftNewLine'
      : side === 'old'
        ? 'commentDraftOldLines'
        : 'commentDraftNewLines';
  return t(key, { line, from: startLine ?? line, to: line });
};

export type CommentDraft = {
  readonly view: HTMLElement;
  /** Moves the box to the selected lines. Returns where it is now: nowhere once an empty box has lost its lines. */
  readonly move: (selected: CommentTarget | undefined) => CommentTarget | undefined;
};

/** One box for the whole diff: the same element every time, so that what was typed survives a redrawing. */
export const commentDraft = (): CommentDraft => {
  const view = document.createElement('div');
  view.className = 'comment-draft';
  const label = document.createElement('div');
  label.className = 'comment-draft-label';
  const input = document.createElement('textarea');
  input.placeholder = t('commentDraftPlaceholder');
  input.setAttribute('aria-label', t('commentDraftPlaceholder'));
  view.append(label, input);
  let shown: CommentTarget | undefined;
  return {
    view,
    move: (selected) => {
      shown = draftTarget({ shown, selected, typed: input.value !== '' });
      if (shown !== undefined) label.textContent = labelOf(shown);
      return shown;
    },
  };
};
