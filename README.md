# slop

HTML pages served by GitHub Pages: https://jpdillingham.github.io/slop/

## Add a page

1. Put the HTML file in `pages/`. If it has assets, use a folder: `pages/<name>/index.html`.
2. Make a thumbnail: `node scripts/site.mjs thumb pages/<name>.html`
3. Add an entry to `pages.json`.
4. Run `node scripts/site.mjs check`, then commit and push.

A page that is not in `pages.json` is still served at its URL, but is not on the index.

## Preview locally

`node scripts/site.mjs serve`, then open http://localhost:8000/
