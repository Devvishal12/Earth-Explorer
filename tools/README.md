# Tools

Development helpers for the Earth Explorer site. They are not part of the
published site — nothing here is linked from any page.

Run them with plain `node` (no install needed):

| Command | What it does |
| --- | --- |
| `node tools/build-pages.mjs` | Regenerates the topic hub pages and the `*-articles.html` pages from `sections.js` and `topics.js`. |
| `node tools/build-pages.mjs --check` | Same, but only reports whether the committed pages still match. |
| `node tools/build-admin.mjs` | Regenerates the per-topic admin pages (`admin/<topic>.html`) from the same topic and section maps. |
| `node tools/build-admin.mjs --check` | Reports whether the committed admin pages still match. |
| `node tools/audit-links.mjs` | Checks that every local link, anchor and asset reference resolves to a file in the repo. |
| `node tools/audit-elements.mjs` | Checks that the element ids each page's own scripts use exist on that page. |

`tools/smoke.mjs` checks the deployed site in a real browser. It needs
Playwright, which is not a dependency of the site:

```
npm i playwright && npx playwright install chromium
node tools/smoke.mjs https://earth-eta-six.vercel.app
```

## Regenerating pages

The hub pages and the `*-articles.html` pages are generated, but they keep each
page's legacy `<style>` block and topic photo. The generator reads those back
out of the current file and preserves them, so running it after editing
`sections.js` or `topics.js` only changes the parts that come from the data.

Always run the `--check` variant first: it tells you whether the committed
pages are still in sync before you overwrite them.
