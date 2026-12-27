/* Build the JavaScript the browser actually loads.

   Why: a cold page load used to be 26 separate module requests (the shell's
   module graph plus the page's). They are now one entry per page plus a handful
   of shared chunks, minified — roughly half the bytes and half the round trips.

   Code splitting is not optional. The shell (app.js) and the page script share
   modules: config.js, the apartment cache, the event bus, the services. If each
   entry were bundled on its own, the page script and the shell would end up with
   two different CONFIG objects and two different event buses, and "the header
   updates when the listing finishes loading" would quietly stop working. With
   `splitting: true` there is exactly one copy of every shared module, in a chunk
   both entries import.

   Sources stay in assets/js/. dist/ is generated *and committed*, so a plain
   checkout (and Netlify, which runs no build) still works; `npm run check`
   rebuilds in memory and fails if the committed output is stale.

   Path mapping: assets/js/app.js → dist/app.js,
                 assets/js/pages/<page>.js → dist/pages/<page>.js */
import { build } from "esbuild";
import { readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "assets/js/bundles");

export function entryPoints() {
  const pages = readdirSync(join(ROOT, "assets/js/pages"))
    .filter(f => f.endsWith(".js"))
    .map(f => `assets/js/pages/${f}`);
  return ["assets/js/app.js", ...pages];
}

export async function buildJs({ write = true, logLevel = "warning" } = {}) {
  if (write) rmSync(OUT, { recursive: true, force: true });
  const result = await build({
    absWorkingDir: ROOT,
    entryPoints: entryPoints(),
    outdir: "assets/js/bundles",
    write,
    entryNames: "[dir]/[name]",
    chunkNames: "chunks/[name]-[hash]",
    bundle: true,
    splitting: true,
    format: "esm",
    // Top-level await (data/amenities.js) and the router's dynamic import need a
    // modern baseline; every browser that can run this site has it.
    target: ["es2022"],
    minify: true,
    legalComments: "none",
    metafile: true,
    logLevel,
  });
  return result;
}

/* Sizes for the build log. */
function dirSize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? dirSize(path) : statSync(path).size;
  }
  return total;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildJs();
  console.log(`assets/js/bundles rebuilt (${(dirSize(OUT) / 1024).toFixed(0)} KB)`);
}
