/* The bundle is what actually ships.

   The source modules are covered by the other tests, but a bundling mistake
   (a chunk that is not emitted, a path the browser cannot resolve) would take
   the whole site down and no test of the sources would notice. So this file
   boots the built shell against the real index.html in jsdom and checks that it
   renders, and that every entry the pages point at exists on disk. */
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { setupDom, mockFetch } from "./helpers/env.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const site = JSON.parse(readFileSync(join(ROOT, "data/site.json"), "utf8"));

function json(body, status = 200) {
  return { status, body };
}

test("the bundles folder exists and has an entry for every page script", () => {
  assert.ok(existsSync(join(ROOT, "assets/js/bundles/app.js")), "assets/js/bundles/app.js is missing — run npm run build");
  const sources = readdirSync(join(ROOT, "assets/js/pages")).filter(f => f.endsWith(".js"));
  for (const page of sources) {
    assert.ok(existsSync(join(ROOT, "assets/js/bundles/pages", page)), `bundles/pages/${page} is missing`);
  }
});

test("every script tag in every page points at a file that exists", () => {
  const pages = ["index.html", ...readdirSync(join(ROOT, "pages")).filter(f => f.endsWith(".html")).map(f => `pages/${f}`)];
  for (const page of pages) {
    const html = readFileSync(join(ROOT, page), "utf8");
    for (const match of html.matchAll(/<script([^>]+)src="([^"]+)"/g)) {
      const [, attrs, src] = match;
      if (/^https?:/.test(src)) continue;
      const file = resolve(ROOT, dirname(page), src.replace(/^\//, ""));
      assert.ok(existsSync(file), `${page} loads ${src}, which does not exist`);
      /* Module scripts must come from bundles/ (they are bundled). The one classic
         script — assets/js/fonts.js — deliberately does not: it has to run
         before the first paint, so it stays tiny and unbundled. */
      if (/type="module"/.test(attrs)) {
        assert.match(src, /assets\/js\/bundles\//, `${page} still loads an unbundled module: ${src}`);
      }
    }
  }
});

test("the built shell boots and paints the header", async () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8")
    // jsdom does not execute module scripts; the test imports the bundle itself.
    .replace(/<script[\s\S]*?<\/script>/g, "");
  const dom = setupDom(html);

  const net = mockFetch(url => {
    const path = new URL(url, "https://mosphatluxuryapartment.com").pathname;
    if (path.endsWith("/data/site.json")) return json(site);
    if (path.endsWith("/data/amenities.json")) return json({ amenities: {}, propertyTypes: [] });
    if (path.endsWith("/data/notice.json")) return json({ enabled: false });
    if (path === "/api/apartments") return json({ ok: true, apartments: [], data: [] });
    if (path === "/api/site-settings") return json({ ok: true, settings: {} });
    if (path === "/api/me") return json({ error: "unauthorized" }, 401);
    if (path.startsWith("/api/availability")) return json({ ok: true, unavailableDates: [], apartments: {} });
    return json({ ok: true });
  });

  try {
    await import("../assets/js/bundles/app.js");

    // The bundle ran far enough to render the chrome the visitor sees first.
    assert.ok(dom.document.querySelector(".site-header"), "the header was not rendered");
    assert.ok(dom.document.querySelector(".site-header nav, .site-header .nav"), "the header has no navigation");
    assert.ok(dom.document.querySelector("#site-footer footer, .site-footer, #site-footer"), "the footer was not rendered");
    assert.match(dom.document.documentElement.getAttribute("data-app-version") || "", /^\d{4}\.\d{2}\.\d{2}\.\d+$/);
  } finally {
    net.restore();
    /* Deliberately no dom.cleanup(): app.js leaves timers and observers behind
       (the notice refresh, the promo bar, the session re-check) and tearing the
       window down under them turns into a stray "document is not defined" after
       the test has already passed. Each test file runs in its own process, so
       leaking this one window cannot affect anything else. */
    await new Promise(resolve => setTimeout(resolve, 50));
    void dom;
  }
});

/* Boot real pages with their real bundles, each in its own process. This is the
   test that would have caught the loadJSON path bug: the source modules worked,
   the bundle asked for the wrong URL and every page fell back to defaults. */
const PAGES = [
  ["index.html", "home"],
  ["pages/apartments.html", "apartments"],
  ["pages/apartment-details.html?slug=executive-suite", "apartment-details"],
  ["pages/booking.html", "booking"],
  ["pages/login.html", "account"],
  ["pages/admin.html", "admin"],
];

test("every page boots its own bundle without an error", async () => {
  for (const [page, bundle] of PAGES) {
    const output = execFileSync(
      process.execPath,
      [join(ROOT, "tests/helpers/page-smoke.mjs"), page, bundle],
      { encoding: "utf8" }
    );
    const result = JSON.parse(output.trim().split("\n").pop());
    assert.deepEqual(result.errors, [], `${page} (${bundle}) logged errors`);
    assert.equal(result.header, true, `${page}: the header did not render`);
    assert.ok(result.heading.length > 0, `${page}: no h1 after boot`);
  }
});

test("every import inside the bundles resolves to a file", () => {
  const files = execFileSync("find", [join(ROOT, "assets/js/bundles"), "-name", "*.js"], { encoding: "utf8" })
    .trim().split("\n").filter(Boolean);

  for (const file of files) {
    const code = readFileSync(file, "utf8");
    for (const match of code.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+)["']/g)) {
      const target = resolve(dirname(file), match[1]);
      assert.ok(existsSync(target), `${file.replace(ROOT + "/", "")} imports ${match[1]}, which does not exist`);
    }
  }
});
