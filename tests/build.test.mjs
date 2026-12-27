/* Generated files must match their sources.

   Two things are generated and committed — assets/css/site.css and the bundles
   in assets/js/bundles/ — because Netlify runs no build and a plain checkout has to
   work. The cost of that choice is a chance of forgetting to rebuild, so this
   file rebuilds both in memory and compares them byte for byte with what is
   committed. If it fails, run `npm run build`. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCss } from "../scripts/build-css.mjs";
import { buildJs } from "../scripts/build-js.mjs";
import { buildSitemap } from "../scripts/build-sitemap.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("assets/css/site.css is exactly what the sources produce", () => {
  const committed = readFileSync(join(ROOT, "assets/css/site.css"), "utf8");
  assert.equal(buildCss(), committed, "assets/css/site.css is stale — run npm run build");
});

test("assets/js/bundles matches the sources", async () => {
  const result = await buildJs({ write: false, logLevel: "silent" });
  const outputs = new Map(result.outputFiles.map(file => [relative(ROOT, file.path), file.text]));

  // Every generated file is present and identical…
  for (const [path, text] of outputs) {
    const file = join(ROOT, path);
    assert.ok(existsSync(file), `${path} is missing — run npm run build`);
    assert.equal(readFileSync(file, "utf8"), text, `${path} is stale — run npm run build`);
  }

  // …and nothing stale is left behind in the folder.
  const onDisk = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (path.endsWith(".js")) onDisk.push(relative(ROOT, path));
    }
  })(join(ROOT, "assets/js/bundles"));

  const extra = onDisk.filter(path => !outputs.has(path));
  assert.deepEqual(extra, [], `stale files in assets/js/bundles: ${extra.join(", ")}`);
});

test("sitemap.xml lists exactly the public pages", () => {
  assert.equal(readFileSync(join(ROOT, "sitemap.xml"), "utf8"), buildSitemap(),
    "sitemap.xml is stale — run npm run build:sitemap");
});

test("the committed bundles are smaller than the sources they replace", () => {
  const pageBytes = dir =>
    readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
      const path = join(dir, entry.name);
      return sum + (entry.isDirectory() ? pageBytes(path) : statSync(path).size);
    }, 0);

  const sourceBytes = pageBytes(join(ROOT, "assets/js")) - pageBytes(join(ROOT, "assets/js/bundles"));
  const distBytes = pageBytes(join(ROOT, "assets/js/bundles"));
  assert.ok(distBytes < sourceBytes, `dist (${distBytes}) is not smaller than the sources (${sourceBytes})`);
});
