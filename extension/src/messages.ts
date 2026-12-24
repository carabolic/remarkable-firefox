import type { EpubImage } from './converter/types.ts';

/** What the popup, the page script and the background page say to each other. */

export interface SaveOptions {
  includeImages: boolean;
  /** Save even if some images need a permission the user has not given. */
  allowMissing: boolean;
}

export type SaveResult =
  | { status: 'saved'; failedImages: number }
  | { status: 'needs-access'; images: number }
  | { status: 'error'; message: string };

/** An image for the EPUB: already downloaded by the page, or for the background page to download. */
export interface PrepareImageRequest {
  type: 'prepare-image';
  source: { blob: Blob } | { url: string };
}

export type PrepareImageResponse = { image: EpubImage } | { error: string; needsAccess: boolean };
