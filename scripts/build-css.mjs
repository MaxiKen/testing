/* Build assets/css/site.css from the source files in assets/css/.

   Why: every page used to load 22 separate stylesheets, one request each, all of
   them render-blocking. The page waited for the last one before it could paint.
   One file, same bytes, same order — nothing else changes.

   The sources stay the place you edit. This script only concatenates them, so
   the result cannot drift from the sources in any way except forgetting to
   rebuild, which `npm run check` catches (tests/site.test.mjs rebuilds the file
   in memory and compares).

   Order matters: this is the order the pages declared the files in (variables
   first, the override layers design.css → fixes.css last). admin.css is not
   included — only pages/admin.html uses it, and it still links it separately. */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const CSS_ORDER = [
  "variables.css",
  "reset.css",
  "typography.css",
  "global.css",
  "layout.css",
  "components.css",
  "header.css",
  "footer.css",
  "property-cards.css",
  "search.css",
  "filters.css",
  "pagination.css",
  "forms.css",
  "gallery.css",
  "calendar.css",
  "booking.css",
  "responsive.css",
  "pages/pages.css",
  "design.css",
  "notice.css",
  "fixes.css",
];

const HEADER = `/* Mosphat Luxury Apartment — generated file, do not edit.

   Built by \`npm run build:css\` from the files listed in scripts/build-css.mjs,
   in this order. Edit the sources in assets/css/ and rebuild.

   Order: ${CSS_ORDER.join(" → ")}
*/

`;

export function buildCss() {
  const parts = CSS_ORDER.map(file => {
    const css = readFileSync(join(ROOT, "assets/css", file), "utf8");
    return `/* ---- assets/css/${file} ---- */\n${css.trimEnd()}\n`;
  });
  return HEADER + parts.join("\n");
}

const target = join(ROOT, "assets/css/site.css");
writeFileSync(target, buildCss());
const bytes = Buffer.byteLength(buildCss());
console.log(`assets/css/site.css written (${CSS_ORDER.length} files, ${(bytes / 1024).toFixed(1)} KB)`);
