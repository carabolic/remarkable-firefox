import type { SaveOptions, SaveResult } from './messages.ts';

const ALL_SITES = { origins: ['*://*/*'] };

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const images = element<HTMLInputElement>('images');
const download = element<HTMLButtonElement>('download');
const status = element('status');
const access = element('access');

async function currentTab(): Promise<browser.tabs.Tab | undefined> {
  return (await browser.tabs.query({ active: true, currentWindow: true }))[0];
}

function show(text: string, isError = false): void {
  status.textContent = text;
  status.classList.toggle('error', isError);
}

async function save(allowMissing: boolean): Promise<void> {
  access.hidden = true;
  download.hidden = false;
  download.disabled = images.disabled = true;
  show('Converting…');
  try {
    report(await convertCurrentTab({ includeImages: images.checked, allowMissing }));
  } finally {
    download.disabled = images.disabled = false;
  }
}

async function convertCurrentTab(options: SaveOptions): Promise<SaveResult> {
  const tab = await currentTab();
  if (tab?.id === undefined) return { status: 'error', message: 'No page is open.' };
  const target = { tabId: tab.id };
  try {
    // On some protected pages this fails; on others it succeeds without running anything.
    const [injection] = await browser.scripting.executeScript({ target, files: ['content.js'] });
    if (!injection || injection.error) throw new Error('Not injected');
  } catch {
    return { status: 'error', message: 'Firefox does not let extensions read this page.' };
  }
  try {
    const [injection] = await browser.scripting.executeScript({
      target,
      func: (options: SaveOptions) => globalThis.saveArticle(options),
      args: [options],
    });
    if (injection?.result) return injection.result as unknown as SaveResult;
  } catch (error) {
    console.error(error);
  }
  return { status: 'error', message: 'The page was closed or reloaded. Please try again.' };
}

function report(result: SaveResult): void {
  if (result.status === 'error') show(result.message, true);
  else if (result.status === 'needs-access') {
    const one = result.images === 1;
    show(
      `${one ? '1 image is' : `${result.images} images are`} stored on another site. ` +
        'To include images like this, Firefox will ask you to allow access to all websites.',
    );
    access.hidden = false;
    download.hidden = true;
  } else {
    const failed = result.failedImages;
    show(failed ? `EPUB saved, but ${failed} ${failed === 1 ? 'image' : 'images'} could not be loaded.` : 'EPUB saved.');
  }
}

download.addEventListener('click', () => save(false));
element('skip').addEventListener('click', () => save(true));
element('allow').addEventListener('click', async () => {
  // Must be the first call: Firefox only shows the question in direct response to a click.
  if (await browser.permissions.request(ALL_SITES)) await save(true);
});
images.addEventListener('change', () => browser.storage.local.set({ includeImages: images.checked }));

const [tab, settings, platform] = await Promise.all([
  currentTab(),
  browser.storage.local.get('includeImages'),
  browser.runtime.getPlatformInfo(),
]);
document.documentElement.classList.toggle('android', platform.os === 'android');
element('page').textContent = tab?.title ?? '';
images.checked = settings.includeImages !== false;
