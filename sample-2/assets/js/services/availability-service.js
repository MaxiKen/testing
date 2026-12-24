import { todayISO, addDaysISO, nightsBetween } from "../utils/helpers.js";
/* DEMO availability. Replace the body of these functions with
   API calls later; page code will not need to change. */
export const AvailabilityService = {
  isDateAvailable(apartment, iso) {
    if (iso < todayISO()) return false;
    const offset = nightsBetween(todayISO(), iso);
    return !(apartment.availability?.blockedOffsets || []).includes(offset);
  },
  check(apartment, checkIn, checkOut) {
    if (!checkIn || !checkOut) return { available: false, nights: 0, unavailableDates: [], reason: "Select dates" };
    const nights = nightsBetween(checkIn, checkOut);
    if (nights <= 0) return { available: false, nights: 0, unavailableDates: [], reason: "Check-out must be after check-in" };
    if (nights < (apartment.minStay || 1)) return { available: false, nights, unavailableDates: [], reason: `Minimum stay is ${apartment.minStay} night(s)` };
    const unavailableDates = [];
    for (let i = 0; i < nights; i++) {
      const d = addDaysISO(checkIn, i);
      if (!this.isDateAvailable(apartment, d)) unavailableDates.push(d);
    }
    return { available: unavailableDates.length === 0, nights, unavailableDates,
             reason: unavailableDates.length ? "Some selected nights are unavailable (demo data)" : "" };
  }
};
