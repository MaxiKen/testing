/* Live guest reviews loaded from Neon Postgres via /api/reviews.

   Same rules as the apartment list: one shared, bounded request (utils/net.js),
   no top-level await that can freeze the page, and a promise that always
   settles so the reviews page can say "couldn't load, try again" instead of
   "No published reviews yet". */
import { fetchJSON } from "../utils/net.js";
import { readCache, writeCache } from "../services/cache-service.js";

function normalizeReview(row) {
  return {
    id: row.id,
    apartmentId: row.apartment_id || "",
    guestName: row.author_name || "Guest",
    rating: Number(row.rating || 5),
    date: row.created_at ? String(row.created_at).slice(0, 10) : "",
    comment: row.comment || "",
  };
}

/* Mutated in place, so pages that hold a reference always see the latest list. */
export const REVIEWS = [];

/* Cache-first, like the apartment list: the last published reviews are painted
   immediately and refreshed in the background. */
(function hydrateReviews() {
  const saved = readCache("reviews", { maxAge: 7 * 24 * 60 * 60 * 1000 });
  if (saved && Array.isArray(saved.data) && saved.data.length) REVIEWS.push(...saved.data);
})();

const listeners = new Set();
export function onReviewsChanged(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let inFlight = null;

export function loadReviews({ force = false } = {}) {
  if (force) inFlight = null;
  if (!inFlight) {
    inFlight = fetchJSON("/api/reviews", { timeout: 6000, retry: 1 })
      .then(data => {
        const rows = Array.isArray(data?.reviews) ? data.reviews : [];
        REVIEWS.length = 0;
        REVIEWS.push(...rows.map(normalizeReview));
        writeCache("reviews", REVIEWS.slice());
        listeners.forEach(fn => { try { fn(REVIEWS); } catch (err) { console.warn(err); } });
        return { ok: true, reviews: REVIEWS, error: null };
      })
      .catch(error => ({ ok: false, reviews: REVIEWS, error }));
  }
  return inFlight;
}

export const reviewsReady = loadReviews();

export function refreshReviews() {
  return loadReviews({ force: true });
}
