// Which rendered view a diff has: a markdown document, an HTML page, or the pictures of an image file.
import { isHtml } from '../repo/render';

import { isMarkdownPath } from './blocks';
import { parseUnified, type DiffPayload } from './diff';
import { imageType, versionImage } from './images';

/** A file whose rendered view is built from the whole text of both versions. */
export const isDocumentPath = (file: string): boolean => isMarkdownPath(file) || isHtml(file);

/** The diffed file is an image, and the payload holds at least one of its versions. */
export const isPictureDiff = ({ file, images }: DiffPayload): boolean =>
  imageType(file) !== undefined &&
  (versionImage(images, 'before', file) !== undefined || versionImage(images, 'after', file) !== undefined);

/** `only`: there are no lines to switch to (a binary image, or an unchanged one). */
export type RenderedKind = 'none' | 'switchable' | 'only';

export const renderedKind = (p: DiffPayload): RenderedKind => {
  const { rows, binary } = parseUnified(p.diff);
  const lines = !binary && rows.length > 0;
  if (isPictureDiff(p)) return lines ? 'switchable' : 'only';
  return lines && isDocumentPath(p.file) ? 'switchable' : 'none';
};
