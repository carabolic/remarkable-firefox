export interface ArticleMeta {
  title: string;
  byline: string | null;
  siteName: string | null;
  excerpt: string | null;
  /** ISO 8601, or null when the page has no usable date. */
  publishedTime: string | null;
  lang: string;
  dir: 'ltr' | 'rtl';
  url: string;
}

/** Cleaned article. `body` belongs to a detached document and may be modified. */
export interface Article {
  meta: ArticleMeta;
  body: HTMLElement;
}

export interface EpubImage {
  bytes: Uint8Array;
  type: 'image/png' | 'image/jpeg';
}

/** Downloads an image and returns it in a format the tablet can show. */
export type LoadImage = (url: string) => Promise<EpubImage>;

export interface ConvertOptions {
  includeImages: boolean;
  loadImage: LoadImage;
  /** Overridable so tests produce stable output. */
  now?: Date;
  id?: string;
}

export interface ConvertResult {
  title: string;
  epub: Uint8Array;
  /** Problems the user may want to know about, such as images that failed. */
  warnings: string[];
}

export class ConversionError extends Error {
  override name = 'ConversionError';
}
