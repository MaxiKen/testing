/* Live apartments loaded from Neon Postgres via /api/apartments.

   One request, shared by everyone who needs it, and never a top-level await:
   importing this module must not hold up the header, the footer or a page's
   first paint. Pages that render apartments await `apartmentsReady`, which is
   bounded by utils/net.js and always settles — with ok:true or ok:false — so a
   slow API costs a "try again" panel, never a frozen page.

   The list is also **cache-first**: the last good answer from this device is put
   into APARTMENTS synchronously, before the request is even made, so a repeat
   visitor sees real apartments in the first paint. The request then refreshes
   them and the page repaints. On a slow connection that is the difference
   between a page and a spinner; on a working one it is invisible. */
import { fetchJSON } from "../utils/net.js";
import { readCache, writeCache } from "../services/cache-service.js";
function slugify(str) {
  return String(str || "apartment")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeMediaUrl(src) {
  if (!src) return "";
  const s = String(src).trim();
  if (s.startsWith("uploads/")) return `/api/media?key=${encodeURIComponent(s)}`;
  return s;
}

function normalizeApartment(row) {
  const extra = row.data && typeof row.data === "object" ? row.data : {};
  const title = row.title || extra.name || "Apartment";
  const rawImages = Array.isArray(extra.images) ? extra.images : [];
  const images = rawImages.map(img => {
    if (typeof img === "string") return { src: normalizeMediaUrl(img), alt: title };
    return { src: normalizeMediaUrl(img.src), alt: img.alt || title };
  }).filter(i => i.src);
  const rawVideos = Array.isArray(extra.videos) ? extra.videos : [];
  const videos = rawVideos.map(v => {
    if (typeof v === "string") return { src: normalizeMediaUrl(v), title };
    return { ...v, src: normalizeMediaUrl(v.src) };
  }).filter(v => v.src);

  return {
    id: row.id,
    slug: extra.slug || slugify(title),
    name: title,
    locationId: extra.locationId || slugify(row.location || extra.neighbourhood || ""),
    city: extra.city || "Abuja",
    state: extra.state || "FCT",
    country: extra.country || "Nigeria",
    neighbourhood: row.location || extra.neighbourhood || "",
    propertyType: extra.propertyType || "Apartment",
    address: extra.address || row.location || "",
    description: extra.description || "",
    highlights: Array.isArray(extra.highlights) ? extra.highlights : [],
    pricePerNight: Number(row.price_per_night ?? extra.pricePerNight ?? 0),
    cleaningFee: Number(extra.cleaningFee ?? 0),
    deposit: Number(extra.deposit ?? 0),
    discountPercent: Number(extra.discountPercent ?? 0),
    bedrooms: Number(row.bedrooms ?? extra.bedrooms ?? 0),
    bathrooms: Number(row.bathrooms ?? extra.bathrooms ?? 0),
    maxGuests: Number(row.max_guests ?? extra.maxGuests ?? 1),
    beds: Array.isArray(extra.beds) ? extra.beds : [],
    amenities: Array.isArray(extra.amenities) ? extra.amenities : [],
    images,
    videos,
    rating: Number(extra.rating ?? 0),
    reviewCount: Number(extra.reviewCount ?? 0),
    featured: Boolean(extra.featured),
    available: extra.available !== false,
    status: extra.available === false ? "hidden" : "active",
    verified: true,
    createdAt: row.created_at || new Date().toISOString(),
    checkInTime: extra.checkInTime || "2:00 PM",
    checkOutTime: extra.checkOutTime || "12:00 PM",
    houseRules: Array.isArray(extra.houseRules) ? extra.houseRules : [],
    blockedDates: Array.isArray(extra.blockedDates) ? extra.blockedDates : [],
    unavailableDates: Array.isArray(extra.unavailableDates) ? extra.unavailableDates : [],
    lat: extra.lat != null && extra.lat !== "" ? Number(extra.lat) : null,
    lng: extra.lng != null && extra.lng !== "" ? Number(extra.lng) : null,
  };
}

/* The live list. Mutated in place, so anything holding a reference (services,
   filters, the footer) sees refreshed data without being rebuilt. */
export const APARTMENTS = [];

const changeListeners = new Set();
/* Subscribe to "the apartment list changed" (first load or a retry). Returns an
   unsubscribe function. */
export function onApartmentsChanged(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

function announce() {
  changeListeners.forEach(fn => { try { fn(APARTMENTS); } catch (err) { console.warn(err); } });
}

/* How long a saved list may be used as a starting point. A week-old list is
   still far more useful than a spinner, and the fresh request replaces it a
   moment later. */
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
let cachedAt = 0;

/* Paint-ready last known list. Runs before anything can subscribe, so pages see
   it on their very first render. */
(function hydrateFromCache() {
  const saved = readCache("apartments", { maxAge: CACHE_MAX_AGE });
  if (!saved || !Array.isArray(saved.data) || !saved.data.length) return;
  const rows = saved.data.map(row => {
    try { return normalizeApartment(row); } catch { return null; }
  }).filter(Boolean);
  if (!rows.length) return;
  APARTMENTS.push(...rows);
  cachedAt = saved.at;
  announce();
})();

/* When the list on screen came from the device's cache rather than the server
   (0 when it came from the network). */
export function apartmentsCachedAt() {
  return cachedAt;
}

let inFlight = null;

/* Resolves to { ok, apartments, error }. Never rejects: a failed load is a
   state the UI paints, not an exception the page has to catch. */
export function loadApartments({ force = false } = {}) {
  if (force) inFlight = null;
  if (!inFlight) {
    inFlight = fetchJSON("/api/apartments", { timeout: 6000, retry: 1 })
      .then(data => {
        const rows = Array.isArray(data?.apartments) ? data.apartments : [];
        const next = rows.map(row => {
          try { return normalizeApartment(row); } catch { return null; }
        }).filter(Boolean);
        APARTMENTS.length = 0;
        APARTMENTS.push(...next);
        cachedAt = 0;
        writeCache("apartments", rows);
        announce();
        return { ok: true, apartments: APARTMENTS, error: null };
      })
      .catch(error => ({
        ok: false,
        apartments: APARTMENTS,
        error,
        /* Something usable is on screen (from the cache): the page keeps it and
           says so, instead of replacing real apartments with an error panel. */
        stale: APARTMENTS.length > 0,
        cachedAt,
      }));
  }
  return inFlight;
}

/* The first load starts as soon as this module is imported, in parallel with
   the rest of the page, but nothing waits on it unless it asks to. */
export const apartmentsReady = loadApartments();

/* Retry entry point for the "Try again" buttons. */
export function refreshApartments() {
  return loadApartments({ force: true });
}
