/* Boot one real page with its real bundle and report what happened.

   Run as a child process so each page gets a fresh module graph: app.js boots
   once per page in a browser, and a shared process would let the first page's
   window leak into the second. Prints a single JSON line.

   Usage: node tests/helpers/page-smoke.mjs <page.html> <bundle-name> */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { setupDom, mockFetch } from "./env.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const [target, bundle] = process.argv.slice(2);
/* "pages/apartment-details.html?slug=x" — the file to load, and the URL the page
   thinks it is on. */
const [htmlRel, query = ""] = target.split("?");

const site = JSON.parse(readFileSync(resolve(ROOT, "data/site.json"), "utf8"));
const html = readFileSync(resolve(ROOT, htmlRel), "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = setupDom(html, `https://mosphatluxuryapartment.com/${htmlRel}${query ? `?${query}` : ""}`);

const json = (body, status = 200) => ({ status, body });

mockFetch(url => {
  const path = new URL(url, "https://mosphatluxuryapartment.com").pathname;
  if (path.endsWith("/data/site.json")) return json(site);
  if (path.endsWith("/data/amenities.json")) return json({ amenities: {}, propertyTypes: [] });
  if (path.endsWith("/data/notice.json")) return json({ enabled: false });
  if (path === "/api/me") return json({ error: "unauthorized" }, 401);
  if (path === "/api/site-settings") return json({ ok: true, settings: {} });
  if (path === "/api/apartments") {
    /* The shape the API actually returns: database columns plus a `data` blob
       (see netlify/functions/apartments.mjs and data/apartments.js). */
    return json({
      ok: true,
      apartments: [{
        id: "apt-1",
        title: "Executive Suite",
        location: "Mabushi",
        price_per_night: 120000,
        bedrooms: 2,
        bathrooms: 2,
        max_guests: 4,
        data: {
          slug: "executive-suite",
          neighbourhood: "Mabushi",
          city: "Abuja",
          state: "FCT",
          propertyType: "Apartment",
          description: "A two-bedroom suite in Mabushi.",
          highlights: ["24/7 power", "Fast Wi-Fi"],
          amenities: ["wifi", "ac"],
          beds: [{ room: "Main bedroom", count: 1, type: "Queen" }],
          images: [{ src: "https://images.unsplash.com/photo-1?w=1200", alt: "Living room" }],
          houseRules: ["No smoking"],
          checkInTime: "2:00 PM",
          checkOutTime: "12:00 PM",
        },
      }],
    });
  }
  if (path.startsWith("/api/availability")) {
    return json({ ok: true, today: "2026-12-26", unavailableDates: ["2026-12-27"], apartments: {} });
  }
  if (path.startsWith("/api/reviews")) return json({ ok: true, reviews: [] });
  if (path.startsWith("/api/bookings")) return json({ ok: true, bookings: [] });
  return json({ ok: true });
});

const errors = [];
process.on("unhandledRejection", error => errors.push(`unhandled: ${error?.message || error}`));
process.on("uncaughtException", error => errors.push(`uncaught: ${error?.message || error}`));

try {
  await import(`${ROOT}/assets/js/bundles/app.js`);
} catch (error) {
  errors.push(`shell: ${error.message}`);
}
try {
  await import(`${ROOT}/assets/js/bundles/pages/${bundle}.js`);
} catch (error) {
  errors.push(`page: ${error.message}`);
}

await new Promise(done => setTimeout(done, 300));

const document = dom.window.document;
process.stdout.write(`${JSON.stringify({
  page: htmlRel,
  bundle,
  header: Boolean(document.querySelector(".site-header")),
  heading: document.querySelector("h1")?.textContent?.trim().slice(0, 40) || "",
  errors,
})}\n`);
process.exit(0);
