import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import type { EpubImage } from '../src/converter/index.ts';

const PAGES = new URL('./pages/', import.meta.url);

/** What a converted page must look like. See README.md for how to add one. */
export interface Expectation {
  url: string;
  title: string;
  lang: string;
  dir?: string;
  byline?: string;
  publishedTime?: string;
  contains: string[];
  excludes: string[];
  headings: string[];
  images: number;
  requests?: string[];
  failing?: string[];
  warnings?: number;
  xhtml?: string[];
  xhtmlExcludes?: string[];
  error?: string;
}

export function pageNames(): string[] {
  return readdirSync(PAGES)
    .filter((f) => f.endsWith('.html'))
    .map((f) => f.slice(0, -5));
}

export function loadPage(name: string): { document: Document; expected: Expectation } {
  const expected = JSON.parse(readFileSync(new URL(`${name}.json`, PAGES), 'utf8')) as Expectation;
  const html = readFileSync(new URL(`${name}.html`, PAGES), 'utf8');
  return { document: new JSDOM(html, { url: expected.url }).window.document, expected };
}

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Stands in for the network: returns a small PNG, or fails for the URLs a page lists as failing. */
export function fakeImages(failing: string[] = []) {
  const requests: string[] = [];
  const loadImage = async (url: string): Promise<EpubImage> => {
    requests.push(url);
    if (failing.includes(url)) throw new Error('HTTP 404');
    return { bytes: new Uint8Array(PIXEL), type: 'image/png' };
  };
  return { requests, loadImage };
}
