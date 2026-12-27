/* Live availability, from the server.

   The calendar, the "Book now" check and the listing's date filter used to
   decide availability from `apartment.availability.blockedOffsets` — a demo
   field nothing ever fills, so every night looked free even when the owner had
   blocked it or a guest had booked it. Availability now comes from
   `/api/availability` (admin blocks + confirmed bookings), which is the same
   data the server checks before it accepts a booking.

   One request per apartment, cached for the life of the page, and one batched
   request for a listing. Everything is bounded by utils/net.js, and a failure
   is reported as "we could not check" instead of being mistaken for "free". */
import { fetchJSON, isAbort } from "../utils/net.js";
import { todayISO, nightsBetween, addDaysISO } from "../utils/helpers.js";

const CACHE_TTL = 60 * 1000;
const MAX_BATCH = 40;

/* apartmentId → { dates:Set, fetchedAt, ok } */
const cache = new Map();
const inFlight = new Map();
let serverToday = "";

export const AvailabilityService = {
  /* The server's idea of today (Abuja). Falls back to the visitor's date. */
  today() {
    return serverToday || todayISO();
  },

  /* Known-unavailable nights for one apartment, or null when not loaded yet. */
  unavailableFor(apartment) {
    if (!apartment) return null;
    const entry = cache.get(apartment.id);
    const local = Array.isArray(apartment.unavailableDates) ? apartment.unavailableDates : [];
    if (!entry) return local.length ? new Set(local) : null;
    return new Set([...entry.dates, ...local]);
  },

  hasFreshData(apartment) {
    const entry = apartment && cache.get(apartment.id);
    return Boolean(entry && Date.now() - entry.fetchedAt < CACHE_TTL);
  },

  /* Load one apartment. Resolves to { ok, unavailable:Set, error }; never throws
     and never rejects a page. */
  async load(apartmentOrId, { force = false } = {}) {
    const id = typeof apartmentOrId === "string" ? apartmentOrId : apartmentOrId?.id;
    if (!id) return { ok: false, unavailable: new Set(), error: new Error("No apartment id") };

    if (!force && this.hasFreshData({ id })) {
      return { ok: true, unavailable: this.unavailableFor({ id }) || new Set(), error: null };
    }
    if (inFlight.has(id)) return inFlight.get(id);

    const request = fetchJSON(`/api/availability?apartmentId=${encodeURIComponent(id)}`, { timeout: 8000, retry: 1 })
      .then(data => {
        const dates = new Set(Array.isArray(data?.unavailableDates) ? data.unavailableDates : []);
        if (data?.today) serverToday = data.today;
        cache.set(id, { dates, fetchedAt: Date.now(), ok: true });
        return { ok: true, unavailable: dates, error: null };
      })
      .catch(error => {
        if (isAbort(error)) return { ok: false, unavailable: new Set(), error, aborted: true };
        /* Keep whatever we already knew; just say it is not fresh. */
        const previous = cache.get(id);
        return { ok: false, unavailable: new Set(previous?.dates || []), error };
      })
      .finally(() => inFlight.delete(id));

    inFlight.set(id, request);
    return request;
  },

  /* Load up to 40 apartments in one request (the listing's date filter). */
  async loadMany(ids = []) {
    const wanted = [...new Set(ids.filter(Boolean))].slice(0, MAX_BATCH);
    const stale = wanted.filter(id => {
      const entry = cache.get(id);
      return !entry || Date.now() - entry.fetchedAt >= CACHE_TTL;
    });
    if (!stale.length) return { ok: true, error: null, loaded: [] };

    try {
      const data = await fetchJSON(`/api/availability?apartmentIds=${encodeURIComponent(stale.join(","))}`, { timeout: 8000, retry: 1 });
      if (data?.today) serverToday = data.today;
      const fetchedAt = Date.now();
      for (const [id, dates] of Object.entries(data?.apartments || {})) {
        cache.set(id, { dates: new Set(Array.isArray(dates) ? dates : []), fetchedAt, ok: true });
      }
      return { ok: true, error: null, loaded: Object.keys(data?.apartments || {}) };
    } catch (error) {
      if (isAbort(error)) return { ok: false, error, aborted: true, loaded: [] };
      return { ok: false, error, loaded: [] };
    }
  },

  isDateAvailable(apartment, iso) {
    if (!iso || iso < this.today()) return false;
    const unavailable = this.unavailableFor(apartment);
    return !unavailable || !unavailable.has(iso);
  },

  /* Synchronous check against what is known now. `checked` says whether the
     answer came from the server or from nothing at all, so callers can decide
     to await load() first (the booking step does) instead of trusting a guess. */
  check(apartment, checkIn, checkOut) {
    if (!apartment) return { available: false, nights: 0, unavailableDates: [], reason: "Choose an apartment", checked: false };
    if (!checkIn || !checkOut) return { available: false, nights: 0, unavailableDates: [], reason: "Select dates", checked: false };

    const nights = nightsBetween(checkIn, checkOut);
    if (nights <= 0) return { available: false, nights, unavailableDates: [], reason: "Check-out must be after check-in", checked: false };

    const minStay = Number(apartment.minStay || 1);
    if (nights < minStay) {
      return { available: false, nights, unavailableDates: [], reason: `Minimum stay is ${minStay} night(s)`, checked: false };
    }

    const unavailable = this.unavailableFor(apartment);
    const checked = Boolean(cache.get(apartment.id));
    const unavailableDates = [];
    for (let i = 0; i < nights; i++) {
      const day = addDaysISO(checkIn, i);
      if (day < this.today() || (unavailable && unavailable.has(day))) unavailableDates.push(day);
    }

    return {
      available: unavailableDates.length === 0,
      nights,
      unavailableDates,
      checked,
      reason: unavailableDates.length ? "Some of those nights are already taken." : "",
    };
  },

  /* Test seam + the "Try again" path. */
  clearCache() {
    cache.clear();
    inFlight.clear();
    serverToday = "";
  },
};
