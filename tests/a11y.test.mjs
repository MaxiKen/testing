/* Accessibility checks that can be automated.

   These are the mechanical ones: a page with no <h1>, an image with no alt, an
   input nobody labelled, a colour pair that fails WCAG. They cannot tell you
   whether a page reads well, but they catch the regressions that make it
   unusable for somebody, and they run on every push.

   The interactive parts (focus trap in the dialog, arrow keys in the calendar)
   are covered by their own tests in modal.test.mjs and calendar.test.mjs. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pages = ["index.html", ...readdirSync(join(ROOT, "pages"))
  .filter(f => f.endsWith(".html")).map(f => `pages/${f}`)];

const read = page => readFileSync(join(ROOT, page), "utf8");

/* Strip <script> and <style> bodies so their contents are not mistaken for markup. */
const markupOnly = html => html
  .replace(/<script[\s\S]*?<\/script>/gi, "")
  .replace(/<style[\s\S]*?<\/style>/gi, "")
  .replace(/<!--[\s\S]*?-->/g, "");

test("every page starts with a skip link to <main>", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    assert.match(html, /<body[^>]*>\s*<a class="skip-link" href="#main"/, `${page}: no skip link as the first thing in <body>`);
    assert.match(html, /<main[^>]*id="main"[^>]*tabindex="-1"/, `${page}: <main> is not the skip target`);
  }
});

test("every page has exactly one h1 and does not skip heading levels", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map(m => Number(m[1]));
    const h1s = levels.filter(level => level === 1).length;
    assert.equal(h1s, 1, `${page}: has ${h1s} h1 elements`);

    let previous = 0;
    for (const level of levels) {
      assert.ok(level <= previous + 1, `${page}: jumps from h${previous} to h${level}`);
      previous = level;
    }
  }
});

test("every image has alt text (empty alt only when it is decorative)", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    for (const match of html.matchAll(/<img\b[^>]*>/g)) {
      const tag = match[0];
      assert.match(tag, /\balt=/, `${page}: <img> without alt: ${tag.slice(0, 90)}`);
      if (/alt=""\s*\/?>/.test(tag)) {
        assert.match(tag, /aria-hidden="true"|role="presentation"/, `${page}: empty alt without aria-hidden: ${tag.slice(0, 90)}`);
      }
    }
  }
});

test("every form control has a label", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    /* ids that a <label for="..."> points at */
    const labelled = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));

    for (const match of html.matchAll(/<(input|select|textarea)\b[^>]*>/g)) {
      const tag = match[0];
      if (/type="(hidden|submit|button|reset)"/.test(tag)) continue;
      const id = tag.match(/\bid="([^"]+)"/)?.[1];
      /* Wrapping a control in a <label> labels it just as well as for="…". */
      const before = html.slice(0, match.index);
      const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
      const hasLabel = (id && labelled.has(id)) ||
        wrapped ||
        /\baria-label=/.test(tag) ||
        /\baria-labelledby=/.test(tag) ||
        /\btitle=/.test(tag);
      assert.ok(hasLabel, `${page}: unlabelled control: ${tag.slice(0, 110)}`);
    }
  }
});

test("every button has an accessible name", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const [, attrs, inner] = match;
      const text = inner.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/gi, "").trim();
      const labelled = /\baria-label=/.test(attrs) || /\baria-labelledby=/.test(attrs) || /\btitle=/.test(attrs);
      assert.ok(text.length > 0 || labelled, `${page}: nameless button: <button${attrs.slice(0, 90)}>`);
    }
  }
});

test("nothing uses a positive tabindex or traps the page open", () => {
  for (const page of pages) {
    const html = markupOnly(read(page));
    for (const match of html.matchAll(/tabindex="(\d+)"/g)) {
      assert.ok(Number(match[1]) <= 0, `${page}: positive tabindex ${match[1]} reorders the page`);
    }
  }
});

test("the palette meets WCAG AA for the colour pairs the site actually uses", () => {
  const css = readFileSync(join(ROOT, "assets/css/variables.css"), "utf8");
  const variable = name => css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`))?.[1];

  const rgb = hex => {
    const value = hex.replace("#", "");
    const full = value.length === 3 ? value.split("").map(c => c + c).join("") : value;
    return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255);
  };
  const luminance = hex => {
    const [r, g, b] = rgb(hex).map(channel =>
      channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };

  const pairs = [
    ["color-text", "color-bg", 4.5, "body text on the page background"],
    ["color-text", "color-card", 4.5, "body text on a card"],
    ["color-muted", "color-bg", 4.5, "muted text on the page background"],
    ["color-primary", "color-bg", 4.5, "the primary colour as link text"],
    ["color-white", "color-primary-dark", 4.5, "white text on the dark brand colour"],
    ["color-white", "color-primary", 4.5, "white text on the primary button"],
    ["color-accent", "color-primary-dark", 4.5, "accent text on the dark brand colour"],
    ["color-border", "color-bg", 1.2, "borders are visible against the background"],
  ];

  for (const [fg, bg, minimum, description] of pairs) {
    const foreground = variable(fg);
    const background = variable(bg);
    assert.ok(foreground && background, `${fg} or ${bg} is missing from variables.css`);
    const value = ratio(foreground, background);
    assert.ok(value >= minimum, `${description}: ${fg} on ${bg} is ${value.toFixed(2)}:1, needs ${minimum}:1`);
  }
});
