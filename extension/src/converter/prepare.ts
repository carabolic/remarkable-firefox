/**
 * Fixes a copy of the page before Readability sees it. Readability discards
 * classes, data attributes and anything hidden, so whatever depends on those
 * has to be rewritten here.
 */

const TINY_IMAGE_PX = 32;
const TARGET_IMAGE_WIDTH = 1200;
const LAZY_SRC = ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'data-url'];
const LAZY_SRCSET = ['data-srcset', 'data-lazy-srcset'];
const SCREEN_READER_ONLY = '.sr-only, .visually-hidden, .screen-reader-text';
const LINE_NUMBERS = '.lineno, .linenos, .line-number, .line-numbers-rows, .gutter, .hljs-ln-numbers';

/** Copies the page, leaving out icons and tracking pixels as they are laid out on screen. */
export function clonePage(page: Document): Document {
  const copy = page.cloneNode(true) as Document;
  const copies = copy.querySelectorAll('img');
  page.querySelectorAll('img').forEach((img, i) => {
    if (isTiny(img) && !isMath(img)) copies[i]?.remove();
  });
  return copy;
}

export function preparePage(doc: Document): void {
  doc.querySelectorAll(SCREEN_READER_ONLY).forEach((el) => el.remove());
  prepareMath(doc);
  prepareCode(doc);
  prepareImages(doc);
}

function isMath(img: Element): boolean {
  return /\bmath|\btex\b|latex/i.test(img.className);
}

function isTiny(img: HTMLImageElement): boolean {
  // A lazy image that has not loaded yet is also small, so only trust loaded ones.
  if (LAZY_SRC.some((name) => img.hasAttribute(name))) return false;
  const declared = [img.getAttribute('width'), img.getAttribute('height')].map((v) => parseInt(v ?? '', 10));
  if (declared.some((size) => size <= 2)) return true;
  if (!img.complete || img.naturalWidth === 0) return false;
  const shown = img.getBoundingClientRect().width;
  return shown > 0 && shown <= TINY_IMAGE_PX;
}

function prepareMath(doc: Document): void {
  // KaTeX, MathJax and Wikipedia output a MathML copy for screen readers plus
  // a visual copy built from spans or an image. Keep only the MathML.
  for (const wrapper of doc.querySelectorAll('.katex, mjx-container, .mwe-math-element')) {
    const math = wrapper.querySelector('math');
    if (math) wrapper.replaceWith(math);
  }
  // The TeX source inside <annotation> would show up as text next to the formula.
  doc.querySelectorAll('annotation, annotation-xml').forEach((el) => el.remove());
}

function prepareCode(doc: Document): void {
  // Highlighters often lay code out as a table: line numbers left, code right.
  for (const table of doc.querySelectorAll('table')) {
    const pres = table.querySelectorAll('pre');
    const code = pres[pres.length - 1];
    if (code && pres.length <= 2 && table.querySelector(LINE_NUMBERS)) table.replaceWith(code);
  }
  for (const pre of doc.querySelectorAll('pre')) {
    pre.querySelectorAll(`${LINE_NUMBERS}, button`).forEach((el) => el.remove());
    // Plain text only: highlighting spans carry no meaning without their colours.
    pre.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    const code = doc.createElement('code');
    code.textContent = (pre.textContent ?? '').replace(/^\n+|\s+$/g, '');
    pre.replaceChildren(code);
  }
}

function prepareImages(doc: Document): void {
  for (const img of doc.querySelectorAll('img')) {
    const src = img.getAttribute('src') ?? '';
    const lazySrc = firstAttribute(img, LAZY_SRC);
    if (lazySrc && (!src || src.startsWith('data:') || /blank|placeholder|spacer|pixel/i.test(src))) {
      img.setAttribute('src', lazySrc);
    }
    const sources = [...(img.closest('picture')?.querySelectorAll('source') ?? []), img].map(
      (el) => firstAttribute(el, LAZY_SRCSET) ?? el.getAttribute('srcset') ?? '',
    );
    const best = pickFromSrcset(sources.join(', '));
    if (best) img.setAttribute('src', best);
    img.removeAttribute('srcset');
    img.removeAttribute('loading');
    img.closest('picture')?.replaceWith(img);
  }
}

function firstAttribute(el: Element, names: string[]): string | null {
  for (const name of names) {
    const value = el.getAttribute(name);
    if (value) return value;
  }
  return null;
}

/** Picks the smallest candidate that is still sharp on the tablet, or else the largest. */
export function pickFromSrcset(srcset: string): string | null {
  const candidates = [...srcset.matchAll(/([^\s,]\S*)\s+(\d+)w/g)]
    .map((m) => ({ url: m[1]!, width: Number(m[2]) }))
    .sort((a, b) => a.width - b.width);
  return (candidates.find((c) => c.width >= TARGET_IMAGE_WIDTH) ?? candidates.at(-1))?.url ?? null;
}
