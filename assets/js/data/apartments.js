/* Live apartments loaded from Neon Postgres via /api/apartments.

   One request, shared by everyone who needs it, and never a top-level await:
   importing this module must not hold up the header, the footer or a page's
   first paint. Pages that render apartments await `apartmentsReady`, which is
   bounded by utils/net.js and always settles — with ok:true or ok:false — so a
   slow API costs a "try again" panel, never a frozen page. */
import { fetchJSON } from "../utils/net.js";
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

let inFlight = null;

/* Resolves to { ok, apartments, error }. Never rejects: a failed load is a
   state the UI paints, not an exception the page has to catch. */
export function loadApartments({ force = false } = {}) {
  if (force) inFlight = null;
  if (!inFlight) {
    inFlight = fetchJSON("/api/apartments", { timeout: 8000, retry: 1 })
      .then(data => {
        const rows = Array.isArray(data?.apartments) ? data.apartments : [];
        const next = rows.map(row => {
          try { return normalizeApartment(row); } catch { return null; }
        }).filter(Boolean);
        APARTMENTS.length = 0;
        APARTMENTS.push(...next);
        announce();
        return { ok: true, apartments: APARTMENTS, error: null };
      })
      .catch(error => ({ ok: false, apartments: APARTMENTS, error }));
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
