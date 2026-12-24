import { Readability } from '@mozilla/readability';
import { cleanArticle } from './clean.ts';
import { clonePage, preparePage } from './prepare.ts';
import { ConversionError, type Article } from './types.ts';

/** Finds the article in a page. The page itself is left untouched. */
export function extractArticle(page: Document, url: string = page.URL): Article {
  const win = page.defaultView;
  if (!win) throw new ConversionError('The page is no longer open.');

  const copy = clonePage(page);
  preparePage(copy);
  const root = copy.documentElement;
  const lang = validLang(root.lang);
  const result = new Readability(copy).parse();
  if (!result?.content || !result.textContent?.trim()) {
    throw new ConversionError('No article text was found on this page.');
  }

  const title = tidy(result.title) ?? tidy(page.title) ?? new URL(url).hostname;
  const body = cleanArticle(result.content, url, win as Window & typeof globalThis);
  // Readability drops a repeated title itself, but only recognises Latin letters.
  const firstHeading = body.querySelector('h1, h2, h3, h4, h5, h6');
  if (firstHeading && tidy(firstHeading.textContent) === title) firstHeading.remove();

  return {
    meta: {
      title,
      byline: tidy(result.byline),
      siteName: tidy(result.siteName),
      excerpt: tidy(result.excerpt),
      publishedTime: isoDate(result.publishedTime),
      lang: validLang(result.lang) ?? lang ?? 'und',
      dir: result.dir === 'rtl' || root.dir === 'rtl' ? 'rtl' : 'ltr',
      url,
    },
    body,
  };
}

function tidy(text: string | null | undefined): string | null {
  return text?.replace(/\s+/g, ' ').trim() || null;
}

function validLang(lang: string | null | undefined): string | null {
  try {
    return lang ? (Intl.getCanonicalLocales(lang.replace('_', '-'))[0] ?? null) : null;
  } catch {
    return null;
  }
}

function isoDate(text: string | null | undefined): string | null {
  const time = Date.parse(text ?? '');
  return Number.isNaN(time) ? null : new Date(time).toISOString().replace(/\.\d+Z$/, 'Z');
}
