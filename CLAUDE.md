# slop

A GitHub Pages site of standalone HTML pages, maintained by Claude. The user drops pages in; you list them and give each one a thumbnail. `.github/workflows/static.yml` publishes `index.html`, `pages.json`, `pages/` and `thumbs/` to GitHub Pages as they are. Anything else at the root is not served unless you add it to that workflow.

- `pages/`: the pages. Either `pages/<name>.html`, or `pages/<name>/index.html` with its assets beside it.
- `thumbs/`: one thumbnail per page, 1280x800 PNG.
- `pages.json`: the list that `index.html` renders. **A page missing from it does not appear on the index.**
- `scripts/site.mjs`: helper with no dependencies.

## Adding pages

When asked to add, sync or publish pages, run `node scripts/site.mjs check` to find what is unlisted. An HTML file dropped in the repo root (other than `index.html`) is also a new page: move it to `pages/`. Then, for each new page:

1. Read the HTML. The site is public, so stop and tell the user if it contains secrets, private data or internal URLs.
2. Give the file a short, lowercase, hyphenated name. Don't rename pages that are already published, because that breaks links.
3. Create the thumbnail: `node scripts/site.mjs thumb pages/<name>.html`
4. **Open the PNG and look at it.** It must show the page recognizably, not a blank screen, spinner, error or cookie banner. See below if it doesn't.
5. Add an entry to `pages.json`:

   ```json
   {
     "path": "pages/<name>.html",
     "title": "Short human title",
     "description": "One plain sentence saying what the page is or does.",
     "thumb": "thumbs/<name>.png",
     "added": "YYYY-MM-DD"
   }
   ```

   All fields are required. The index sorts by `added`, newest first.
6. Run `check` again. It must print `OK`.

Don't change a page's content unless asked. Don't edit `index.html` to add a page.

## When the thumbnail is bad

- Still loading or mid-animation: retry with `--wait 15000`.
- Needs interaction first (a start screen, an empty form), or `thumb` produces no screenshot (common with heavy WebGL pages): use browser tools, if you have them, to get the page into a good state. Preview with `node scripts/site.mjs serve`, set the viewport to 1280x800, and save the screenshot over the PNG in `thumbs/`.
- Still no good: make a simple 1280x800 HTML card in a temp directory that represents the page, and screenshot that.

## Updating and removing

- Page changed visibly: rerun `thumb` and look at the result. Update the title or description if they are now wrong. Keep `added`.
- Page removed: delete its file, thumbnail and `pages.json` entry together.

## Publishing

Pushing `master` deploys the site to https://jpdillingham.github.io/slop/ through GitHub Actions. Commit each page with its thumbnail and `pages.json` entry. Push when the user asks to publish.
