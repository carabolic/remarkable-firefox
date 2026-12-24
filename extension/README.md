# Web page to EPUB converter

The core of a Firefox extension (desktop and Android) that sends articles to a reMarkable tablet.
So far this is only the converter: a page goes in, an EPUB comes out. There is no popup, login or upload yet.

## How it works

`convertPage()` in `src/converter/index.ts` runs these steps on a copy of the page:

1. `prepare.ts` fixes what the next step would lose: lazy images, formulas, code with line numbers.
2. `extract.ts` finds the article with [Readability](https://github.com/mozilla/readability), the library behind Firefox Reader View.
3. `clean.ts` keeps only safe, valid HTML and repairs links, headings and nesting.
4. `images.ts` downloads images. One that fails leaves a visible note and a warning.
5. `epub.ts` adds the title, author, date and contents list, and zips the EPUB.

`browser-image.ts` downloads and resizes images with browser APIs. The automated tests use a stand-in for it, because they do not run in a browser.

## Commands

```shell
npm install
npm test             # convert the test pages and check the results
npm run typecheck
npm run test:epub    # validate the EPUBs; needs Java and `pip install epubcheck`
```

`npm run build:samples` writes the EPUBs to `out/samples`, so you can try them on a tablet.

## Adding a test page

Add `name.html` and `name.json` to `test/pages`. The JSON lists what the result must look like: text that has to
appear (`contains`) or must not (`excludes`), the headings and the number of images. `Expectation` in
`test/helpers.ts` lists every field. Write pages by hand and do not commit copies of real articles, which are copyrighted.
