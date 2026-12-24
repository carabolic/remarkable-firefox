import { absoluteUrl } from './clean.ts';
import type { Article, EpubImage, LoadImage } from './types.ts';

const PARALLEL_DOWNLOADS = 4;

export interface PackedImage extends EpubImage {
  name: string;
}

export function removeImages(body: HTMLElement): void {
  for (const figure of [...body.querySelectorAll('figure')]) {
    if (figure.querySelector('img') && !figure.querySelector('table, pre, blockquote, math')) figure.remove();
  }
  body.querySelectorAll('img').forEach((img) => img.remove());
}

/** Loads every image once, points the article at the packed copies and marks the ones that failed. */
export async function packImages(article: Article, loadImage: LoadImage) {
  const byUrl = new Map<string, HTMLImageElement[]>();
  for (const img of [...article.body.querySelectorAll('img')]) {
    const src = img.getAttribute('src') ?? '';
    const url = src.startsWith('data:image/') ? src : absoluteUrl(src, article.meta.url);
    if (!url) img.remove();
    else byUrl.set(url, [...(byUrl.get(url) ?? []), img]);
  }

  const queue = [...byUrl.keys()];
  const loaded = new Map<string, EpubImage>();
  const warnings: string[] = [];
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        loaded.set(url, await loadImage(url));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        warnings.push(`Image could not be loaded: ${url.slice(0, 200)} (${reason})`);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, worker));

  const images: PackedImage[] = [];
  for (const [url, elements] of byUrl) {
    const image = loaded.get(url);
    if (!image) {
      for (const img of elements) img.replaceWith(placeholder(img));
      continue;
    }
    const name = `images/${images.length + 1}.${image.type === 'image/png' ? 'png' : 'jpg'}`;
    images.push({ ...image, name });
    for (const img of elements) {
      img.setAttribute('src', name);
      if (!img.hasAttribute('alt')) img.setAttribute('alt', '');
    }
  }
  return { images, warnings };
}

function placeholder(img: HTMLImageElement): HTMLElement {
  const span = img.ownerDocument.createElement('span');
  span.className = 'missing-image';
  span.textContent = `[Image not available${img.alt.trim() ? `: ${img.alt.trim()}` : ''}]`;
  return span;
}
