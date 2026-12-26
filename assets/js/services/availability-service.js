import { todayISO, addDaysISO, nightsBetween } from "../utils/helpers.js";

/* Blocked/unavailable dates come from three places:
   1. Admin "Availability" toggle → apartment.blockedDates ("YYYY-MM-DD" or "a:b" ranges)
   2. Confirmed/checked-in bookings → apartment.unavailableDates (from /api/availability)
   3. Legacy demo data → apartment.availability.blockedOffsets (days from today)
   All of them must be respected, or a guest can pick dates that cannot be booked. */
const dateCache = new WeakMap();

function expandEntry(set, raw) {
  const s = String(raw || "").trim();
  if (!s) return;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { set.add(s); return; }
  const m = s.match(/^(\d{4}-\d{2}-\d{2})\s*[:–-]\s*(\d{4}-\d{2}-\d{2})$/);
  if (!m) return;
  let d = m[1];
  let guard = 0;
  while (d <= m[2] && guard++ < 400) {
    set.add(d);
    d = addDaysISO(d, 1);
  }
}

function blockedSet(apartment) {
  if (dateCache.has(apartment)) return dateCache.get(apartment);
  const set = new Set();
  [...(apartment?.blockedDates || []), ...(apartment?.unavailableDates || [])]
    .forEach((item) => expandEntry(set, item));
  dateCache.set(apartment, set);
  return set;
}

/* Called after live dates arrive from the API so the cache is not stale. */
export function invalidateAvailability(apartment) {
  if (apartment) dateCache.delete(apartment);
}

export const AvailabilityService = {
  isDateAvailable(apartment, iso) {
    if (!apartment || !iso) return false;
    if (iso < todayISO()) return false;
    if (blockedSet(apartment).has(iso)) return false;
    const offsets = apartment.availability?.blockedOffsets || [];
    if (offsets.length) {
      const offset = nightsBetween(todayISO(), iso);
      if (offsets.includes(offset)) return false;
    }
    return true;
  },
  check(apartment, checkIn, checkOut) {
    if (!checkIn || !checkOut) return { available: false, nights: 0, unavailableDates: [], reason: "Select dates" };
    const nights = nightsBetween(checkIn, checkOut);
    if (!(nights > 0)) return { available: false, nights: 0, unavailableDates: [], reason: "Check-out must be after check-in" };
    if (checkIn < todayISO()) return { available: false, nights, unavailableDates: [], reason: "Check-in cannot be in the past" };
    if (nights < (apartment.minStay || 1)) {
      return { available: false, nights, unavailableDates: [], reason: `Minimum stay is ${apartment.minStay} night(s)` };
    }
    const unavailableDates = [];
    for (let i = 0; i < nights; i++) {
      const d = addDaysISO(checkIn, i);
      if (!this.isDateAvailable(apartment, d)) unavailableDates.push(d);
    }
    return {
      available: unavailableDates.length === 0,
      nights,
      unavailableDates,
      reason: unavailableDates.length
        ? `${unavailableDates.length === 1 ? "One of those nights is" : `${unavailableDates.length} of those nights are`} already booked or blocked. Please pick different dates.`
        : "",
    };
  },
};
