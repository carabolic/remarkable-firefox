# Web to reMarkable (unofficial)

A Firefox extension, for desktop and Android, that turns the article you are reading into an EPUB for a reMarkable
tablet. So far it saves the EPUB as a download. Logging in and sending it straight to the tablet come later.

## Try it

You need Node.js 22 or newer (built and tested with 22.24 on Linux). For the exact same build, use `npm ci`, which
installs the versions in `package-lock.json`.

```shell
npm install
npm run build    # writes out/extension and out/web-to-remarkable.zip
```

**Desktop:** open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and pick
`out/web-to-remarkable.zip`. It stays until you close Firefox.

**Android:** connect the phone by USB with USB debugging on, and turn on "Remote debugging via USB" in the settings of
Firefox. Then, with `adb` installed:

```shell
adb devices      # shows the device id
npx web-ext run --source-dir out/extension --target firefox-android --firefox-apk org.mozilla.firefox --android-device <device id>
```

The extension is in the Firefox menu, under Extensions.

## Parts of the extension

- `popup.ts` is the window that opens from the toolbar or menu. It puts `content.ts` into the page when you tap the button.
- `content.ts` converts the page and saves the EPUB.
- `background.ts` resizes images, and downloads the ones the page itself may not read.

The extension can only read a page after you open its popup there. Access to all websites is optional, and only used
for images stored on another site.

## How the converter works

`convertPage()` in `src/converter/index.ts` runs these steps on a copy of the page:

1. `prepare.ts` fixes what the next step would lose: lazy images, formulas, code with line numbers.
2. `extract.ts` finds the article with [Readability](https://github.com/mozilla/readability), the library behind Firefox Reader View.
3. `clean.ts` keeps only safe, valid HTML and repairs links, headings and nesting.
4. `images.ts` downloads images. One that fails leaves a visible note and a warning.
5. `epub.ts` adds the title, author, date and contents list, and zips the EPUB.

`browser-image.ts` resizes images with browser APIs. The automated tests do not run in a browser, so they use a
stand-in for it and do not cover the popup, `content.ts` or `background.ts`. Try those in Firefox after changing them.

## Commands

```shell
npm test             # convert the test pages and check the results
npm run typecheck
npm run test:epub    # validate the EPUBs; needs Java and `pip install epubcheck`
```

`npm run build:samples` writes the EPUBs to `out/samples`, so you can try them on a tablet.

## Adding a test page

Add `name.html` and `name.json` to `test/pages`. The JSON lists what the result must look like: text that has to
appear (`contains`) or must not (`excludes`), the headings and the number of images. `Expectation` in
`test/helpers.ts` lists every field. Write pages by hand and do not commit copies of real articles, which are copyrighted.
