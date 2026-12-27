/* One definition of "today" and of a night, shared by every function.

   The guest's timezone must never decide whether a booking is in the past, so
   every date comparison on the server happens in Abuja time. */

export function lagosToday(at = new Date()) {
  return at.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
}

export function addDaysISO(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nightsBetween(checkIn, checkOut) {
  const ms = Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : 0;
}

export function toISODate(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  return String(value).slice(0, 10);
}

/* Every night a stay covers: check-in is a night, check-out is the morning
   after — so [in, out) is the set of nights. */
export function expandNights(startStr, endStr) {
  const dates = [];
  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return dates;
  for (let d = new Date(start); d < end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
    if (dates.length > 366) break;
  }
  return dates;
}
