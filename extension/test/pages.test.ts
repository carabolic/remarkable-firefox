import { JSDOM } from 'jsdom';
import JSZip from 'jszip';
import { describe, expect, test } from 'vitest';
import { convertPage } from '../src/converter/index.ts';
import { fakeImages, loadPage, pageNames } from './helpers.ts';

describe.each(pageNames())('%s', (name) => {
  const { document, expected } = loadPage(name);
  const { requests, loadImage } = fakeImages(expected.failing);
  const before = document.documentElement.outerHTML;
  const convert = () => convertPage(document, { includeImages: true, loadImage });

  if (expected.error) {
    test('reports why it cannot be converted', async () => {
      await expect(convert()).rejects.toThrow(expected.error);
    });
    return;
  }

  test('converts as expected', async () => {
    const result = await convert();
    const zip = await JSZip.loadAsync(result.epub);
    const xhtml = await zip.file('OEBPS/article.xhtml')!.async('string');
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    const parsed = new JSDOM(xhtml, { contentType: 'application/xhtml+xml' }).window.document;
    const text = parsed.body.textContent ?? '';

    expect(result.title).toBe(expected.title);
    expect(opf).toContain(`<dc:language>${expected.lang}</dc:language>`);
    expect(parsed.documentElement.getAttribute('dir')).toBe(expected.dir ?? 'ltr');
    if (expected.byline) expect(opf).toContain(`<dc:creator>${expected.byline}</dc:creator>`);
    if (expected.publishedTime) expect(opf).toContain(`<dc:date>${expected.publishedTime}</dc:date>`);

    for (const snippet of expected.contains) expect(text).toContain(snippet);
    for (const snippet of expected.excludes) expect(text).not.toContain(snippet);
    for (const snippet of expected.xhtml ?? []) expect(xhtml).toContain(snippet);
    for (const snippet of expected.xhtmlExcludes ?? []) expect(xhtml).not.toContain(snippet);

    const headings = [...parsed.querySelectorAll('h1, h2, h3, h4, h5, h6')];
    expect(headings.map((h) => `${h.localName} ${h.textContent}`)).toEqual(expected.headings);
    expect(zip.file(/^OEBPS\/images\//)).toHaveLength(expected.images);
    if (expected.requests) expect(requests).toEqual(expected.requests);
    expect(result.warnings).toHaveLength(expected.warnings ?? 0);
  });

  test('leaves the page itself unchanged', () => {
    expect(document.documentElement.outerHTML).toBe(before);
  });
});

test('leaves images out when asked', async () => {
  const { document } = loadPage('images');
  const { requests, loadImage } = fakeImages();
  const { epub } = await convertPage(document, { includeImages: false, loadImage });
  const xhtml = await (await JSZip.loadAsync(epub)).file('OEBPS/article.xhtml')!.async('string');
  expect(requests).toEqual([]);
  expect(xhtml).not.toMatch(/<img|<figure|just before five/);
});

test('starts with an uncompressed mimetype entry', async () => {
  const { document } = loadPage('news');
  const { epub } = await convertPage(document, { includeImages: true, loadImage: fakeImages().loadImage });
  expect(Buffer.from(epub.slice(30, 58)).toString()).toBe('mimetypeapplication/epub+zip');
});
