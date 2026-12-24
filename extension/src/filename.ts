const MAX_LENGTH = 100;

/** Turns an article title into a file name that is valid on every system. */
export function epubFilename(title: string): string {
  const name = title
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+/, '');
  // Cut by character, so an emoji is never split in half.
  const short = [...name].slice(0, MAX_LENGTH).join('').replace(/[\s.]+$/, '');
  return `${short || 'article'}.epub`;
}
