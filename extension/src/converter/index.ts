import { buildEpub } from './epub.ts';
import { extractArticle } from './extract.ts';
import { packImages, removeImages } from './images.ts';
import type { ConvertOptions, ConvertResult } from './types.ts';

export * from './types.ts';
export { extractArticle, buildEpub, packImages };

/** Turns the article on a page into an EPUB. */
export async function convertPage(page: Document, options: ConvertOptions, url?: string): Promise<ConvertResult> {
  const article = extractArticle(page, url);
  if (!options.includeImages) removeImages(article.body);
  const { images, warnings } = await packImages(article, options.loadImage);
  const serializer = new (page.defaultView as Window & typeof globalThis).XMLSerializer();
  const epub = await buildEpub(article, images, (node) => serializer.serializeToString(node), options);
  return { title: article.meta.title, epub, warnings };
}
