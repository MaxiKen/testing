/* robots.txt and sitemap.xml, generated per request.
   Both used to hard-code a guessed domain ("TODO: confirm ... is the real
   domain"), which meant a wrong host in every crawler's queue. The domain now
   comes from the request itself, so it is right on the Netlify preview URL, on
   the live domain, and on any future domain — no edit needed anywhere. */
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl } from "./_lib/env.mjs";

/* Pages that are public and worth indexing. Private pages carry
   <meta name="robots" content="noindex"> and are never listed here. */
const PAGES = [
  "",
  "pages/apartments.html",
  "pages/locations.html",
  "pages/about.html",
  "pages/contact.html",
  "pages/faq.html",
  "pages/reviews.html",
  "pages/booking-lookup.html",
  "pages/privacy-policy.html",
  "pages/terms.html",
  "pages/cancellation-policy.html",
  "pages/cookie-policy.html",
];

const DISALLOW = [
  "/pages/admin.html",
  "/pages/profile.html",
  "/pages/edit-profile.html",
  "/pages/my-bookings.html",
  "/pages/wishlist.html",
  "/pages/login.html",
  "/pages/register.html",
  "/pages/forgot-password.html",
  "/pages/booking.html",
  "/pages/booking-success.html",
];

function originOf(req) {
  try {
    const url = new URL(req.url);
    const forwardedHost = req.headers.get("x-forwarded-host");
    const forwardedProto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;
    return url.origin;
  } catch {
    return "https://mosphatluxuryapartment.com";
  }
}

function text(body, contentType, maxAge = 3600) {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": `public, max-age=${maxAge}, stale-while-revalidate=86400`,
    },
  });
}

const escapeXml = s => String(s).replace(/[<>&'"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

/* Detail pages are data, so they are read from the database when it answers.
   If it does not, the static pages still go out — a sitemap must never fail. */
async function detailUrls() {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return [];
  try {
    const sql = neon(dbUrl);
    const apartments = await sql`SELECT data->>'slug' AS slug, data->>'neighbourhood' AS hood, location FROM apartments`;
    const urls = new Set();
    for (const row of apartments) {
      const slug = row.slug || String(row.hood || row.location || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (slug) urls.add(`pages/apartment-details.html?slug=${encodeURIComponent(slug)}`);
      const place = String(row.hood || row.location || "").trim();
      if (place) urls.add(`pages/location-details.html?slug=${place.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`);
    }
    return [...urls];
  } catch (err) {
    console.error("sitemap: could not read apartments", err);
    return [];
  }
}

export default async (req) => {
  const origin = originOf(req);
  const url = new URL(req.url);
  const kind = url.searchParams.get("type") || (url.pathname.endsWith("robots.txt") ? "robots" : "sitemap");

  if (kind === "robots") {
    const body = [
      "# Generated per request: the domain below always matches the host serving it.",
      "User-agent: *",
      "Allow: /",
      ...DISALLOW.map(path => `Disallow: ${path}`),
      "",
      "User-agent: GPTBot",
      "Allow: /",
      "",
      "User-agent: CCBot",
      "Allow: /",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      "",
    ].join("\n");
    return text(body, "text/plain; charset=utf-8");
  }

  const urls = [...PAGES, ...(await detailUrls())];
  const today = new Date().toISOString().slice(0, 10);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(path => `  <url><loc>${escapeXml(`${origin}/${path}`)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`;
  return text(body, "application/xml; charset=utf-8", 600);
};
