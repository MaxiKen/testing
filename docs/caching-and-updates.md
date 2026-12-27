# Caching, service worker and updates

Why an old version must never stick around, and how an update reaches an open tab without throwing away a half-filled form.

## One source of truth (SPA + SEO HTML)

There is **one** set of pages, not two. Every route is a real full HTML
document (`index.html`, `pages/*.html`) that works on a cold load, for
crawlers, and for social previews. The SPA layer (`assets/js/components/router.js`)
does not keep a second copy of the pages: on navigation it fetches that
**same** HTML file, swaps only `<main>`, syncs `<title>`/meta/canonical/OG,
and re-imports the same `assets/js/pages/<page>.js`.

So a change to a page means editing that one HTML file plus its one page
script — never two places. Header, footer, notice and config are rendered
from single components (`components/header.js`, `components/footer.js`,
`components/notice.js`, `config.js`).

### Caching rules (why an old version must never stick around)

| Layer | Setting | Effect |
|---|---|---|
| `router.js` | no HTML memoisation, `fetch(..., {cache: "no-store"})` | Soft navigation always gets the current HTML |
| `sw.js` (`CACHE_NAME`, versioned) | network-first for HTML/JS/CSS/JSON, `cache: "no-store"` | Deploys appear immediately |
| `sw.js` offline fallback | cached copy of **that exact URL** only | No longer shows the home page (or another page) when a request fails |
| `_headers` | `/*.html` and `/assets/*`: `max-age=0, must-revalidate` | Browsers and the Netlify CDN revalidate, so old JS/CSS is not served for days |
| `assets/js/version.js` | `APP_VERSION` | Check the console (`Mosphat build …`) or `<html data-app-version>` to confirm a tab runs the latest deploy |
| new service worker | reloads the tab once on `controllerchange` | An open tab picks up the new build instead of the old cached one |

When you deploy, bump `APP_VERSION` in `assets/js/version.js` and the
`CACHE_NAME` in `sw.js` together (the current build is `2026.12.26.5` /
`mosphat-v20`), and add `Cache-Control: no-cache` for anything new that the
browser must re-fetch — `/sw.js` and `manifest.webmanifest` already have it in
`_headers`.
