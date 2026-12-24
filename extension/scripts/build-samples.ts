/** Writes one EPUB per test page to out/samples, for epubcheck and for reading on a tablet. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { convertPage } from '../src/converter/index.ts';
import { fakeImages, loadPage, pageNames } from '../test/helpers.ts';

rmSync('out/samples', { recursive: true, force: true });
mkdirSync('out/samples', { recursive: true });
for (const name of pageNames()) {
  const { document, expected } = loadPage(name);
  if (expected.error) continue;
  const { epub } = await convertPage(document, { includeImages: true, ...fakeImages(expected.failing) });
  writeFileSync(`out/samples/${name}.epub`, epub);
}
