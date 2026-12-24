import { toEpubImage } from './converter/browser-image.ts';
import type { PrepareImageRequest, PrepareImageResponse } from './messages.ts';

const TIMEOUT_MS = 15_000;

/**
 * Images are prepared here and not in the page for two reasons: the extension
 * can download from other sites once the user allows it, and in a page Firefox
 * blocks extension scripts from reading the results of some image functions.
 */
browser.runtime.onMessage.addListener((message: PrepareImageRequest) => {
  if (message?.type === 'prepare-image') return prepareImage(message.source);
});

async function prepareImage(source: PrepareImageRequest['source']): Promise<PrepareImageResponse> {
  try {
    if ('blob' in source) return { image: await toEpubImage(source.blob) };

    const { protocol, hostname } = new URL(source.url);
    if (protocol !== 'https:' && protocol !== 'http:') return { error: 'Unsupported address', needsAccess: false };
    if (!(await browser.permissions.contains({ origins: [`${protocol}//${hostname}/*`] }))) {
      return { error: 'No access to this site', needsAccess: true };
    }
    const response = await fetch(source.url, { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return { error: `HTTP ${response.status}`, needsAccess: false };
    return { image: await toEpubImage(await response.blob()) };
  } catch (error) {
    return { error: String(error), needsAccess: false };
  }
}
