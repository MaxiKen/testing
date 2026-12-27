/* Whole-site checks that are cheap and catch the boring breakages: a link to a
   page that does not exist, an asset that was renamed, an icon nobody ships, a
   script with a syntax error, an import pointing at a deleted file.

   Everything runs against the files in this repository — no server, no network. */
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://mosphatluxuryapartment.com";

const read = path => readFileSync(join(ROOT, path), "utf8");

function walk(dir, out = []) {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

const htmlPages = ["index.html", ...walk("pages").filter(f => f.endsWith(".html"))];
const jsFiles = walk("assets/js").filter(f => f.endsWith(".js"));
const fnFiles = walk("netlify/functions").filter(f => f.endsWith(".mjs"));

test("every page has the head a shared link needs", () => {
  for (const page of htmlPages) {
    const html = read(page);
    assert.match(html, /<html lang="en"/, `${page}: no lang`);
    assert.match(html, /<title>[^<]{10,}<\/title>/, `${page}: no useful <title>`);
    assert.match(html, /<meta name="description" content="[^"]{20,}"/, `${page}: no description`);
    assert.match(html, /rel="canonical" href="https:\/\/mosphatluxuryapartment\.com/, `${page}: no canonical`);
    assert.match(html, /rel="icon"/, `${page}: no favicon link`);
    assert.match(html, /rel="apple-touch-icon"/, `${page}: no apple-touch-icon`);
  }
});

test("every page has an h1, even before the JavaScript runs", () => {
  for (const page of htmlPages) {
    assert.match(read(page), /<h1[\s>]/, `${page}: no heading at all until JS renders`);
  }
});

test("social preview metadata is on every public page", () => {
  for (const page of htmlPages) {
    if (page.endsWith("admin.html")) continue; // noindex: never shared
    const html = read(page);
    assert.match(html, /property="og:image" content="https:\/\/mosphatluxuryapartment\.com\/assets\/og-image\.png"/, `${page}: no og:image`);
    assert.match(html, /name="twitter:card"/, `${page}: no twitter:card`);
  }
});

test("the icons and preview image the pages point at exist", () => {
  assert.ok(existsSync(join(ROOT, "favicon.ico")), "a browser asking for /favicon.ico must not 404");
  for (const asset of [
    "assets/icons/icon.svg",
    "assets/icons/icon-32.png",
    "assets/icons/icon-192.png",
    "assets/icons/icon-512.png",
    "assets/icons/apple-touch-icon.png",
    "favicon.ico",
    "assets/og-image.png",
    "manifest.webmanifest",
    "sw.js",
    "robots.txt",
    "sitemap.xml",
  ]) {
    assert.ok(existsSync(join(ROOT, asset)), `missing ${asset}`);
  }
});

test("the manifest is valid JSON and lists the shipped icons", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.name?.length > 0, true);
  const sizes = manifest.icons.map(icon => icon.sizes);
  assert.ok(sizes.includes("192x192"), "no 192px icon");
  assert.ok(sizes.includes("512x512"), "no 512px icon");
  for (const icon of manifest.icons) {
    assert.ok(existsSync(join(ROOT, icon.src.replace(/^\//, ""))), `manifest points at missing ${icon.src}`);
  }
});

/* Local links and assets must resolve to a file in the repository. */
function localTargets(html) {
  const targets = [];
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = match[1];
    if (/^(https?:|mailto:|tel:|data:|#|javascript:)/i.test(url)) continue;
    targets.push(url.split("#")[0].split("?")[0]);
  }
  return targets.filter(Boolean);
}

function resolveTarget(page, target) {
  if (target.startsWith("/api/") || target.startsWith("/.netlify/")) return null; // functions
  if (target === "/" || target === "") return "index.html";
  const base = target.startsWith("/") ? "" : dirname(page);
  let candidate = resolve(ROOT, base, target.replace(/^\//, ""));
  if (!extname(candidate) || candidate.endsWith("/")) candidate = join(candidate, "index.html");
  return candidate.startsWith(ROOT) ? candidate : null;
}

test("every internal link and asset in every page exists", () => {
  const broken = [];
  for (const page of htmlPages) {
    for (const target of localTargets(read(page))) {
      const file = resolveTarget(page, target);
      if (file && !existsSync(file)) broken.push(`${page} → ${target}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("every page referenced by the sitemap exists", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.ok(urls.length > 5, "the sitemap should list the public pages");
  for (const url of urls) {
    const path = url.replace(SITE, "").replace(/^\//, "") || "index.html";
    const file = join(ROOT, path.endsWith("/") || !extname(path) ? join(path, "index.html") : path);
    assert.ok(existsSync(file), `sitemap lists a missing page: ${url}`);
  }
});

test("robots.txt keeps private pages out of search results", () => {
  const robots = read("robots.txt");
  assert.doesNotMatch(robots, /TODO/i, "no leftover TODO");
  for (const page of ["admin.html", "my-bookings.html", "profile.html", "booking.html"]) {
    assert.match(robots, new RegExp(`Disallow: /pages/${page.replace(".", "\\.")}`), `robots.txt allows ${page}`);
  }
});

test("the security and caching headers are in place", () => {
  const headers = read("_headers");
  assert.match(headers, /Content-Security-Policy: .*default-src 'self'/);
  assert.match(headers, /script-src 'self'/);
  assert.match(headers, /Strict-Transport-Security/);
  assert.match(headers, /\/sw\.js\n\s+Cache-Control: no-cache/, "the service worker must not be cached");
});

test("the CSP allows the frames the pages actually embed", () => {
  const csp = read("_headers").match(/Content-Security-Policy: ([^\n]+)/)[1];
  const frameSrc = csp.match(/frame-src ([^;]+)/)[1];
  // The apartment map (maps.google.com) and video tours (YouTube / Vimeo).
  for (const host of ["https://maps.google.com", "https://www.youtube-nocookie.com", "https://player.vimeo.com"]) {
    assert.ok(frameSrc.includes(host), `CSP frame-src blocks ${host}`);
  }
  assert.match(csp, /script-src 'self'/);
});

test("the site returns our own 404 page, with a 404 status", () => {
  const toml = read("netlify.toml");
  assert.match(toml, /from = "\/\*"\n\s+to = "\/pages\/404\.html"\n\s+status = 404/);
  assert.ok(existsSync(join(ROOT, "pages/404.html")));
});

test("no page still loads the removed demo data store", () => {
  for (const file of [...jsFiles, ...htmlPages]) {
    const text = read(file);
    assert.doesNotMatch(text, /booking-service\.js|data\/bookings\.js/, `${file} still imports the demo booking store`);
  }
});

test("every script and function parses", () => {
  for (const file of [...jsFiles, ...fnFiles, ...walk("tests").filter(f => f.endsWith(".mjs"))]) {
    try {
      execFileSync(process.execPath, ["--check", join(ROOT, file)], { stdio: "pipe" });
    } catch (err) {
      assert.fail(`${file} does not parse:\n${err.stderr?.toString() || err.message}`);
    }
  }
});

test("every relative import points at a file that exists", () => {
  const missing = [];
  for (const file of [...jsFiles, ...fnFiles, ...walk("tests").filter(f => f.endsWith(".mjs"))]) {
    const text = read(file);
    for (const match of text.matchAll(/(?:from\s+|import\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
      const specifier = match[1].split("?")[0].split("#")[0];
      const target = resolve(ROOT, dirname(file), specifier);
      if (!existsSync(target)) missing.push(`${file} → ${match[1]}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("the service worker cache name is bumped by hand, so it must be present", () => {
  assert.match(read("sw.js"), /const CACHE_NAME = "mosphat-v\d+"/);
});

test("the build stamp exists so a deploy can be verified", () => {
  assert.match(read("assets/js/version.js"), /APP_VERSION = "\d{4}\.\d{2}\.\d{2}\.\d+"/);
});

test("no page carries the old static-server start scripts", () => {
  for (const file of walk(".").filter(f => f.endsWith(".html"))) {
    assert.doesNotMatch(read(file), /START-MAC|START-WINDOWS/);
  }
});
