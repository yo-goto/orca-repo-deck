// Which rendered view a diff has: a markdown document, or the pictures of an image file.
import { isMarkdownPath } from './blocks';
import { parseUnified, type DiffPayload } from './diff';
import { imageType, versionImage } from './images';

/** The diffed file is an image, and the payload holds at least one of its versions. */
export const isPictureDiff = ({ file, images }: DiffPayload): boolean =>
  imageType(file) !== undefined &&
  (versionImage(images, 'before', file) !== undefined || versionImage(images, 'after', file) !== undefined);

/** Why a markdown document cannot be built from the diff; pictures are read from the files instead. */
export const renderedBlocker = (p: DiffPayload): 'truncated' | 'excerpt' | undefined => {
  if (isPictureDiff(p)) return undefined;
  if (p.truncated === true) return 'truncated';
  return p.excerpt === true ? 'excerpt' : undefined;
};

/** `only`: there are no lines to switch to (a binary image, or an unchanged one). */
export type RenderedKind = 'none' | 'switchable' | 'only';

export const renderedKind = (p: DiffPayload): RenderedKind => {
  const { rows, binary } = parseUnified(p.diff);
  const lines = !binary && rows.length > 0;
  if (isPictureDiff(p)) return lines ? 'switchable' : 'only';
  return lines && isMarkdownPath(p.file) ? 'switchable' : 'none';
};
