import type { EpubImage } from './types.ts';

// Largest reMarkable screen (Paper Pro). More pixels only make the file bigger.
const MAX_WIDTH = 1620;
const MAX_HEIGHT = 2160;
const JPEG_QUALITY = 0.85;

/**
 * Loads an image with browser APIs. Run it where the extension may fetch from
 * other sites, normally the background page.
 */
export async function loadBrowserImage(url: string, signal?: AbortSignal): Promise<EpubImage> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const blob = await response.blob();
  const { source, width, height, close } = await decode(blob);
  try {
    const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
    if (scale === 1 && (blob.type === 'image/png' || blob.type === 'image/jpeg')) {
      return { bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type };
    }
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas available');
    // The page is white, and JPEG would turn transparent areas black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    // Line art stays sharp as PNG; photos are far smaller as JPEG.
    const type = /png|svg|gif/.test(blob.type) ? 'image/png' : 'image/jpeg';
    const output = await canvas.convertToBlob({ type, quality: JPEG_QUALITY });
    return { bytes: new Uint8Array(await output.arrayBuffer()), type };
  } finally {
    close();
  }
}

async function decode(blob: Blob) {
  if (!blob.type.includes('svg')) {
    const bitmap = await createImageBitmap(blob);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  // createImageBitmap does not accept SVG files.
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  // An SVG without a size of its own reports 0.
  const width = image.naturalWidth || 800;
  const height = image.naturalHeight || 600;
  return { source: image, width, height, close: () => URL.revokeObjectURL(url) };
}
