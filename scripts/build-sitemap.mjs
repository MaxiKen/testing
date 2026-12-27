/* Write sitemap.xml from the pages that actually exist.

   It used to be a hand-maintained list, which meant a new page was invisible to
   search engines until somebody remembered to add it, and a deleted page stayed
   in the sitemap for a year.

   The rules:
   - every .html page in the repository is a candidate;
   - anything with <meta name="robots" content="noindex…"> is left out
     (admin, and any page the owner marks private later);
   - the transactional and account pages are left out even if they are not
     marked, because they are not useful search results;
   - no <lastmod>: it would make the output change on every build and turn the
     "is the sitemap current?" check into noise. Google does not need it.

   Output is deterministic, so tests/build.test.mjs can rebuild it in memory and
   compare it byte for byte. */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://mosphatluxuryapartment.com";

/* Transactional pages: they exist for one guest, one moment. */
const EXCLUDED = new Set([
  "pages/404.html",
  "pages/admin.html",
  "pages/booking.html",
  "pages/booking-success.html",
  "pages/booking-lookup.html",
  "pages/edit-profile.html",
  "pages/forgot-password.html",
  "pages/login.html",
  "pages/my-bookings.html",
  "pages/profile.html",
  "pages/register.html",
  "pages/reset-password.html",
  "pages/wishlist.html",
]);

export function sitemapPages() {
  const pages = ["index.html", ...readdirSync(join(ROOT, "pages"))
    .filter(file => file.endsWith(".html"))
    .map(file => `pages/${file}`)];

  return pages
    .filter(page => !EXCLUDED.has(page))
    .filter(page => !/<meta name="robots"[^>]*noindex/i.test(readFileSync(join(ROOT, page), "utf8")))
    .sort();
}

function url(page) {
  return page === "index.html" ? `${SITE}/` : `${SITE}/${page}`;
}

export function buildSitemap() {
  const entries = sitemapPages()
    .map(page => `  <url>\n    <loc>${url(page)}</loc>\n    <changefreq>${page.includes("apartment") ? "daily" : "monthly"}</changefreq>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pages = sitemapPages();
  writeFileSync(join(ROOT, "sitemap.xml"), buildSitemap());
  console.log(`sitemap.xml written (${pages.length} pages)`);
}
