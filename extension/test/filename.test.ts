import { expect, test } from 'vitest';
import { epubFilename } from '../src/filename.ts';

test.each([
  ['Why? A "short" history: part 1/2', 'Why A short history part 1 2.epub'],
  ['../../etc/passwd', 'etc passwd.epub'],
  ['お茶をいれる時間', 'お茶をいれる時間.epub'],
  ['???', 'article.epub'],
  ['Wait...', 'Wait.epub'],
  ['😀'.repeat(150), `${'😀'.repeat(100)}.epub`],
])('%s', (title, expected) => {
  expect(epubFilename(title)).toBe(expected);
});
