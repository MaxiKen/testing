import { CONFIG } from "../config.js";
export function formatPrice(amount, currency = CONFIG.currency) {
  try {
    return new Intl.NumberFormat(CONFIG.locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch { return CONFIG.currencySymbol + Number(amount).toLocaleString("en-NG"); }
}
export function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso + "T12:00:00").toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/* Payment timestamps are always shown in Abuja time with the clock time,
   never a bare date. Used by the receipt, My Bookings, Admin and WhatsApp. */
export const PAYMENT_TIME_ZONE = "Africa/Lagos";

export function formatDateTime(value) {
  if (!value) return "—";
  let raw = value;
  if (typeof raw === "string") {
    raw = raw.trim();
    // Postgres timestamps look like "2026-12-24 15:42:00+00" — normalise for Safari/iOS.
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)) {
      raw = raw.replace(" ", "T");
      if (!/(z|[+-]\d{2}:?\d{2})$/i.test(raw)) raw += "Z";
    }
  }
  const d = raw instanceof Date ? raw : new Date(
    typeof raw === "number" ? (raw > 1e12 ? raw : raw * 1000) : String(raw)
  );
  if (Number.isNaN(d.getTime())) return "—";
  const date = new Intl.DateTimeFormat("en-NG", {
    timeZone: PAYMENT_TIME_ZONE, day: "numeric", month: "short", year: "numeric",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-NG", {
    timeZone: PAYMENT_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true,
  }).format(d).replace(/\s?(am|pm)\b/i, m => m.toUpperCase());
  return `${date} · ${time} (WAT)`;
}

/* Clock-only helper for "dates held until …" notices. */
export function formatTime(value) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "—";
  const time = new Intl.DateTimeFormat("en-NG", {
    timeZone: PAYMENT_TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true,
  }).format(d).replace(/\s?(am|pm)\b/i, m => m.toUpperCase());
  const sameDay = new Intl.DateTimeFormat("en-CA", { timeZone: PAYMENT_TIME_ZONE }).format(d)
    === new Intl.DateTimeFormat("en-CA", { timeZone: PAYMENT_TIME_ZONE }).format(new Date());
  const day = sameDay ? "" : new Intl.DateTimeFormat("en-NG", {
    timeZone: PAYMENT_TIME_ZONE, day: "numeric", month: "short",
  }).format(d) + " · ";
  return `${day}${time} (WAT)`;
}
