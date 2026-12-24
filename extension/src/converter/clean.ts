import createDOMPurify from 'dompurify';

/** Reduces article HTML to what is valid in an EPUB and useful on an e-ink page. */

const TAGS = [
  'a', 'abbr', 'article', 'aside', 'b', 'bdi', 'bdo', 'blockquote', 'br', 'caption', 'cite', 'code', 'dd', 'del',
  'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr',
  'i', 'img', 'ins', 'kbd', 'li', 'main', 'mark', 'ol', 'p', 'pre', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'section',
  'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul', 'var',
];
const MATH_TAGS = [
  'math', 'merror', 'mfrac', 'mi', 'mmultiscripts', 'mn', 'mo', 'mover', 'mpadded', 'mphantom', 'mprescripts', 'mroot',
  'mrow', 'ms', 'mspace', 'msqrt', 'mstyle', 'msub', 'msubsup', 'msup', 'mtable', 'mtd', 'mtext', 'mtr', 'munder',
  'munderover', 'none', 'semantics',
];
const ATTRIBUTES = [
  'alt', 'colspan', 'dir', 'href', 'id', 'lang', 'rowspan', 'src', 'start',
  'accent', 'accentunder', 'columnalign', 'display', 'fence', 'linethickness', 'mathvariant', 'separator', 'stretchy',
];
/** Dropped together with their contents; other unknown tags keep their text. */
const DROP = ['script', 'style', 'noscript', 'template', 'dialog', 'form', 'button', 'input', 'select', 'textarea', 'svg', 'canvas'];
const BLOCKS = 'p, div, ul, ol, dl, table, pre, blockquote, figure, h1, h2, h3, h4, h5, h6, hr, section, article, aside, header, footer, main';
const INLINES = 'span, b, i, em, strong, u, s, small, mark, sub, sup, code, cite, q, abbr, del, ins, time, p, h1, h2, h3, h4, h5, h6';

export function cleanArticle(html: string, pageUrl: string, win: Window & typeof globalThis): HTMLElement {
  const doc = new win.DOMParser().parseFromString(html, 'text/html');
  replaceEmbeds(doc, pageUrl);

  const body = createDOMPurify(win).sanitize(doc.body, {
    ALLOWED_TAGS: [...TAGS, ...MATH_TAGS, 'body'],
    ALLOWED_ATTR: ATTRIBUTES,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    FORBID_CONTENTS: DROP,
    IN_PLACE: true,
  }) as unknown as HTMLElement;

  repairStructure(body);
  repairLinks(body, pageUrl);
  shiftHeadings(body);
  markWideTables(body);
  removeEmpty(body);
  return body;
}

/** A tablet page cannot play anything, so leave a link instead of a gap. */
function replaceEmbeds(doc: Document, pageUrl: string): void {
  for (const el of doc.querySelectorAll('iframe, video, audio, embed, object')) {
    const source =
      el.getAttribute('src') ?? el.getAttribute('data') ?? el.querySelector('source')?.getAttribute('src') ?? '';
    const url = absoluteUrl(source, pageUrl);
    if (!url) {
      el.remove();
      continue;
    }
    const kind = el.localName === 'audio' ? 'Audio' : 'Video';
    const link = doc.createElement('a');
    link.setAttribute('href', url);
    link.textContent = `[${kind}: ${el.getAttribute('title') || new URL(url).hostname}]`;
    const p = doc.createElement('p');
    p.append(link);
    el.replaceWith(p);
  }
}

/** Browsers accept nesting that EPUB readers may reject, such as a list item without a list. */
function repairStructure(body: HTMLElement): void {
  for (const el of [...body.querySelectorAll(INLINES)]) {
    if (el.querySelector(BLOCKS)) rename(el, 'div');
  }
  for (const li of [...body.querySelectorAll('li')]) {
    if (!li.parentElement?.matches('ul, ol')) rename(li, 'div');
  }
  for (const list of body.querySelectorAll('ul, ol')) {
    for (const child of [...list.childNodes]) {
      if (child.nodeType === 1 && (child as Element).localName === 'li') continue;
      if (!child.textContent?.trim() && !(child.nodeType === 1 && (child as Element).querySelector('img'))) {
        child.remove();
        continue;
      }
      const li = body.ownerDocument.createElement('li');
      child.replaceWith(li);
      li.append(child);
    }
  }
  for (const caption of [...body.querySelectorAll('figcaption')]) {
    const parent = caption.parentElement;
    const edge = parent?.firstElementChild === caption || parent?.lastElementChild === caption;
    const first = parent?.querySelector(':scope > figcaption') === caption;
    if (parent?.localName !== 'figure' || !edge || !first) rename(caption, 'div');
  }
  for (const dl of [...body.querySelectorAll('dl')]) {
    const names = [...dl.children].map((c) => c.localName);
    const ok = names[0] === 'dt' && names.at(-1) === 'dd' && names.every((n) => n === 'dt' || n === 'dd');
    if (!ok) {
      dl.querySelectorAll(':scope > dt, :scope > dd').forEach((el) => rename(el, 'div'));
      rename(dl, 'div');
    }
  }
  for (const el of [...body.querySelectorAll('dt, dd')]) {
    if (el.parentElement?.localName !== 'dl') rename(el, 'div');
  }
}

function rename(el: Element, tag: string): void {
  const next = el.ownerDocument.createElement(tag);
  if (el.id) next.id = el.id;
  next.append(...el.childNodes);
  el.replaceWith(next);
}

function repairLinks(body: HTMLElement, pageUrl: string): void {
  const page = pageUrl.split('#')[0];
  const ids = new Set<string>();
  for (const el of body.querySelectorAll('[id]')) {
    // An XML id cannot repeat, contain spaces or start with a digit.
    if (!/^[A-Za-z_][\w.-]*$/.test(el.id) || ids.has(el.id)) el.removeAttribute('id');
    else ids.add(el.id);
  }
  for (const link of [...body.querySelectorAll('a')]) {
    let href = link.getAttribute('href') ?? '';
    if (page && href.startsWith(`${page}#`)) href = href.slice(page.length);
    if (href.startsWith('#')) {
      if (ids.has(href.slice(1))) link.setAttribute('href', href);
      else link.removeAttribute('href');
      continue;
    }
    const url = absoluteUrl(href, pageUrl);
    if (url) link.setAttribute('href', url);
    else link.removeAttribute('href');
  }
  for (const link of [...body.querySelectorAll('a a')]) link.replaceWith(...link.childNodes);
}

export function absoluteUrl(url: string, base: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, base);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

/** The title is the only h1; the article's own headings start at h2 without skipping levels. */
function shiftHeadings(body: HTMLElement): void {
  const open: number[] = [];
  for (const heading of [...body.querySelectorAll('h1, h2, h3, h4, h5, h6')]) {
    if (!heading.textContent?.trim()) {
      heading.remove();
      continue;
    }
    const level = Number(heading.localName[1]);
    while (open.length && open.at(-1)! >= level) open.pop();
    open.push(level);
    const target = `h${Math.min(open.length + 1, 6)}`;
    if (target !== heading.localName) rename(heading, target);
  }
}

function markWideTables(body: HTMLElement): void {
  for (const table of body.querySelectorAll('table')) {
    const columns = Math.max(0, ...[...table.rows].map((row) => row.cells.length));
    if (columns > 4) table.className = 'wide';
  }
}

function removeEmpty(body: HTMLElement): void {
  const keep = 'img, hr, math, br, td, th';
  for (const el of [...body.querySelectorAll('p, div, span, section, figure, ul, ol, a, aside, header, footer, table')].reverse()) {
    if (el.id || el.textContent?.trim() || el.querySelector(keep)) continue;
    el.remove();
  }
}
