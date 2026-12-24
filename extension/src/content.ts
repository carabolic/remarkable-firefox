import { ConversionError, convertPage } from './converter/index.ts';
import { epubFilename } from './filename.ts';
import type { PrepareImageRequest, PrepareImageResponse, SaveOptions, SaveResult } from './messages.ts';

const TIMEOUT_MS = 15_000;

declare global {
  var saveArticle: (options: SaveOptions) => Promise<SaveResult>;
}

/** The popup injects this file into the page and then calls this function. */
globalThis.saveArticle = async ({ includeImages, allowMissing }) => {
  let needAccess = 0;
  const loadImage = async (url: string) => {
    const result = await prepareImage(url);
    if ('image' in result) return result.image;
    if (result.needsAccess) needAccess++;
    throw new Error(result.error);
  };
  try {
    const { title, epub, warnings } = await convertPage(document, { includeImages, loadImage });
    if (needAccess && !allowMissing) return { status: 'needs-access', images: needAccess };
    download(epub, epubFilename(title));
    return { status: 'saved', failedImages: warnings.length };
  } catch (error) {
    if (!(error instanceof ConversionError)) console.error('[Web to reMarkable]', error);
    return {
      status: 'error',
      message: error instanceof ConversionError ? error.message : 'Something went wrong while converting this page.',
    };
  }
};

/** Tries the page's own access first, which covers most sites without any extra permission. */
async function prepareImage(url: string): Promise<PrepareImageResponse> {
  let source: PrepareImageRequest['source'] = { url };
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { error: `HTTP ${response.status}`, needsAccess: false };
    source = { blob: await response.blob() };
  } catch {
    // Not readable by the page, so let the background page download it.
  }
  const request: PrepareImageRequest = { type: 'prepare-image', source };
  return browser.runtime.sendMessage(request);
}

/** Saves through a link, which works the same way on desktop and Android and needs no permission. */
function download(epub: Uint8Array, filename: string): void {
  const url = URL.createObjectURL(new Blob([epub as BlobPart], { type: 'application/epub+zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
