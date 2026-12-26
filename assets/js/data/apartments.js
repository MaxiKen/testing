/* Live apartments loaded from Neon Postgres via /api/apartments. */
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


/* ---------------------------------------------------------------------------
   Loading strategy

   The old code awaited one unbounded request, so a slow database froze the
   whole page. A hard 9s cap then fixed the freeze but called a *slow* database
   a failure, so pages showed "we couldn't load this" while the data was still
   on its way. This does neither:

   - nothing blocks the page shell: the header, footer and promo paint from
     static config, and page content waits on APARTMENTS_READY;
   - a slow answer is given time: two attempts, 15s then 10s, roughly 25s in
     total, which covers a cold database with room to spare;
   - "couldn't load" is only reported when both attempts really failed, and a
     cached copy from the last 3 minutes always wins over both.
--------------------------------------------------------------------------- */
const CACHE_KEY = "mosphat_apartments_cache_v1";
const CACHE_TTL_MS = 3 * 60 * 1000;
const ATTEMPT_TIMEOUTS = [15000, 10000];  // ms per attempt, in order (~25s total)
const RETRY_GAP = 600;

export const APARTMENTS = [];
/* Pages ask this before saying "not found": a failed request is not the same as
   an apartment that does not exist, and must never be reported as one. */
export const APARTMENTS_STATUS = { failed: false };

let state = "loading";                    // loading | ready | failed
const listeners = new Set();
let resolveReady;
export const APARTMENTS_READY = new Promise(resolve => { resolveReady = resolve; });

/* The plain boot-guard script watches this so it never replaces a placeholder
   while the data is still on its way. */
function publishState(next) {
  state = next;
  APARTMENTS_STATUS.failed = next === "failed";
  try { window.MOSPHAT_DATA_STATE = next; } catch {}
}

/* Runs the callback now if the data already settled, otherwise as soon as it does. */
export function onApartmentsReady(fn) {
  if (state !== "loading") { try { fn(); } catch {} return () => {}; }
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function readCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    if (!parsed.at || Date.now() - Number(parsed.at) > CACHE_TTL_MS) return null;
    return parsed.rows;
  } catch {
    return null;
  }
}

function writeCache(rows) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rows })); } catch {}
}

/* One attempt, hard-capped so a dead connection cannot hang the page. */
async function attempt(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("/api/apartments", { cache: "no-store", signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.apartments) ? data.apartments : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchApartmentRows() {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  for (let i = 0; i < ATTEMPT_TIMEOUTS.length; i++) {
    const rows = await attempt(ATTEMPT_TIMEOUTS[i]);
    if (rows) return rows;
    if (i < ATTEMPT_TIMEOUTS.length - 1) await new Promise(r => setTimeout(r, RETRY_GAP));
  }
  return null;
}

/* Fill the exported array in place: every service and page already holds a
   reference to it, so callers see fresh data without re-importing anything. */
function applyRows(rows) {
  const next = rows.map(normalizeApartment);
  APARTMENTS.length = 0;
  APARTMENTS.push(...next);
}

function settle(next) {
  publishState(next);
  resolveReady();
  listeners.forEach(fn => { try { fn(); } catch {} });
  listeners.clear();
}

const cachedRows = readCache();
if (cachedRows) {
  applyRows(cachedRows);          // instant paint from the last few minutes
  settle("ready");
  /* Then quietly confirm with the server. Failure here is invisible: the cached
     content is already on screen and is at most 3 minutes old. */
  attempt(ATTEMPT_TIMEOUTS[0]).then(rows => {
    if (!rows || !rows.length) return;
    writeCache(rows);
    applyRows(rows);
  }).catch(() => {});
} else {
  publishState("loading");
  fetchApartmentRows().then(rows => {
    if (rows) {
      writeCache(rows);
      applyRows(rows);
      settle("ready");
    } else {
      settle("failed");
    }
  }).catch(() => settle("failed"));
}
