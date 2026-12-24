import JSZip from 'jszip';
import type { PackedImage } from './images.ts';
import type { Article, ArticleMeta } from './types.ts';

const CSS = `body { line-height: 1.5; }
h1 { line-height: 1.2; margin: 0 0 0.4em; }
h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.4em 0 0.4em; page-break-after: avoid; }
.byline { font-size: 0.85em; margin: 0 0 2em; }
img { max-width: 100%; height: auto; }
figure { margin: 1.2em 0; page-break-inside: avoid; }
figcaption { font-size: 0.85em; margin-top: 0.4em; }
blockquote { margin: 1em 0 1em 1em; padding-left: 1em; border-left: 2px solid #000; }
pre { font-size: 0.8em; line-height: 1.35; white-space: pre-wrap; overflow-wrap: break-word; }
code, kbd, samp { font-family: monospace; }
table { border-collapse: collapse; font-size: 0.85em; margin: 1em 0; }
table.wide { font-size: 0.65em; }
th, td { border: 1px solid #000; padding: 0.25em 0.4em; text-align: start; vertical-align: top; }
.missing-image { font-style: italic; }
`;

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

export async function buildEpub(
  article: Article,
  images: PackedImage[],
  serialize: (node: Node) => string,
  { now = new Date(), id = crypto.randomUUID() }: { now?: Date; id?: string } = {},
): Promise<Uint8Array> {
  const { meta, body } = article;
  addHeader(body, meta);
  const nav = navigation(body, meta);
  const hasMath = body.querySelector('math') !== null;

  const zip = new JSZip();
  // Readers identify an EPUB by this entry: it must come first and stay uncompressed.
  const add = (name: string, data: string | Uint8Array, compression: 'STORE' | 'DEFLATE' = 'DEFLATE') =>
    zip.file(name, data, { compression, createFolders: false, date: now });
  add('mimetype', 'application/epub+zip', 'STORE');
  add('META-INF/container.xml', CONTAINER);
  add('OEBPS/content.opf', packageDocument(meta, images, hasMath, now, id));
  add('OEBPS/nav.xhtml', nav);
  add('OEBPS/style.css', CSS);
  add('OEBPS/article.xhtml', xhtml(meta, meta.title, serialize(body)));
  for (const image of images) add(`OEBPS/${image.name}`, image.bytes, 'STORE');
  return zip.generateAsync({ type: 'uint8array' });
}

function addHeader(body: HTMLElement, meta: ArticleMeta): void {
  const doc = body.ownerDocument;
  const title = doc.createElement('h1');
  title.textContent = meta.title;
  const line = doc.createElement('p');
  line.className = 'byline';
  const link = doc.createElement('a');
  link.setAttribute('href', meta.url);
  link.textContent = meta.siteName ?? new URL(meta.url).hostname.replace(/^www\./, '');
  const details = [meta.byline, meta.publishedTime?.slice(0, 10)].filter(Boolean).join(' · ');
  line.append(details ? `${details} · ` : '', link);
  body.prepend(title, line);
}

function navigation(body: HTMLElement, meta: ArticleMeta): string {
  const taken = new Set([...body.querySelectorAll('[id]')].map((el) => el.id));
  let counter = 0;
  let list = '';
  let subsections = '';
  let current = '';
  const flush = () => {
    if (current) list += `<li>${current}${subsections ? `<ol>${subsections}</ol>` : ''}</li>`;
    current = subsections = '';
  };
  for (const heading of body.querySelectorAll('h1, h2, h3')) {
    if (!heading.id) {
      do counter++;
      while (taken.has(`section-${counter}`));
      heading.id = `section-${counter}`;
    }
    const text = (heading.textContent ?? '').replace(/\s+/g, ' ').trim();
    const entry = `<a href="article.xhtml#${heading.id}">${escape(text)}</a>`;
    if (heading.localName === 'h3') subsections += `<li>${entry}</li>`;
    else {
      flush();
      current = entry;
    }
  }
  flush();
  return xhtml(meta, meta.title, `<body><nav epub:type="toc" id="toc"><ol>${list}</ol></nav></body>`);
}

function xhtml(meta: ArticleMeta, title: string, body: string): string {
  const lang = meta.lang === 'und' ? '' : ` xml:lang="${escape(meta.lang)}" lang="${escape(meta.lang)}"`;
  return stripInvalid(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"${lang} dir="${meta.dir}">
<head><title>${escape(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
${body}
</html>`);
}

function packageDocument(meta: ArticleMeta, images: PackedImage[], hasMath: boolean, now: Date, id: string): string {
  const optional = (tag: string, value: string | null) => (value ? `\n    <dc:${tag}>${escape(value)}</dc:${tag}>` : '');
  const items = images
    .map((image, i) => `\n    <item id="image-${i + 1}" href="${image.name}" media-type="${image.type}"/>`)
    .join('');
  return stripInvalid(`<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:uuid:${escape(id)}</dc:identifier>
    <dc:title>${escape(meta.title)}</dc:title>
    <dc:language>${escape(meta.lang)}</dc:language>${optional('creator', meta.byline)}${optional('publisher', meta.siteName)}${optional('description', meta.excerpt)}${optional('date', meta.publishedTime)}${optional('source', meta.url)}
    <meta property="dcterms:modified">${now.toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>
    <item id="article" href="article.xhtml"${hasMath ? ' properties="mathml"' : ''} media-type="application/xhtml+xml"/>
    <item id="style" href="style.css" media-type="text/css"/>${items}
  </manifest>
  <spine page-progression-direction="${meta.dir}"><itemref idref="article"/></spine>
</package>`);
}

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/** One stray control character makes the whole file unreadable as XML. */
function stripInvalid(xml: string): string {
  return xml.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}
