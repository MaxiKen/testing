/* Validation rules, in one place, used by the browser and by the functions.

   There used to be three answers to "what is a valid email": one in the client
   validators, one in bookings.mjs, one in newsletter.mjs. They disagreed at the
   edges, which is how a form accepts an address the server then rejects.

   This file is plain ES module code with no dependencies and no secrets, so both
   sides can import it: the browser from /shared/validation.mjs, the functions
   through netlify/functions/_lib/validate.mjs. It is the only definition.

   Rules here are about *shape* (is this an email? is this a date?). Business
   rules — minimum stay, price, availability — stay on the server, because they
   depend on data the browser must not be trusted with. */

/* ---------- limits (shared so the browser can warn before the server refuses) ---------- */
export const LIMITS = {
  nameMin: 2,
  nameMax: 120,
  emailMax: 254,
  phoneMinDigits: 10,
  phoneMaxDigits: 15,
  notesMax: 1000,
  reviewMax: 2000,
  referenceLength: 6,
  maxNights: 90,
  guestsMax: 30,
};

/* ---------- email ---------- */
/* Deliberately simple and strict-ish: something@something.tld, no spaces, no
   two dots in the domain. The server is still the authority; this only stops the
   obvious typos before a round trip. */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export const isEmail = value => {
  const email = String(value ?? "").trim();
  return email.length > 0 && email.length <= LIMITS.emailMax && EMAIL_RE.test(email);
};

export const normalizeEmail = value => String(value ?? "").trim().toLowerCase();

/* ---------- phone ---------- */
/* Nigerian numbers arrive as 0810 007 2678, +234 810 007 2678, 2348100072678 or
   with punctuation. Compare digits only. */
export const phoneDigits = value => String(value ?? "").replace(/\D/g, "");

export const isPhone = value => {
  const digits = phoneDigits(value);
  if (digits.length < LIMITS.phoneMinDigits || digits.length > LIMITS.phoneMaxDigits) return false;
  return /^\+?[\d\s()-]+$/.test(String(value ?? "").trim());
};

/* 0810… → +234810…: one shape for wa.me links and for the database. */
export function normalizePhone(value) {
  let digits = phoneDigits(value);
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length === 11) digits = "234" + digits.slice(1);
  if (digits.length === 10 && !digits.startsWith("0")) digits = "234" + digits;
  return `+${digits}`;
}

/* ---------- names, notes ---------- */
export const isName = value => {
  const name = String(value ?? "").trim();
  return name.length >= LIMITS.nameMin && name.length <= LIMITS.nameMax;
};

export const isNotes = value => String(value ?? "").length <= LIMITS.notesMax;

/* ---------- dates ---------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isISODate(value) {
  const text = String(value ?? "").slice(0, 10);
  if (!DATE_RE.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export const nightsBetween = (checkIn, checkOut) => {
  const ms = Date.parse(`${String(checkOut).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(checkIn).slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : 0;
};

/* The stay itself: ordered, not absurdly long, not in the past. `today` is passed
   in so the caller decides what "today" means (the server uses Abuja time). */
export function checkStay({ checkIn, checkOut, today, maxNights = LIMITS.maxNights } = {}) {
  if (!isISODate(checkIn) || !isISODate(checkOut)) return "Dates must be in YYYY-MM-DD format.";
  const nights = nightsBetween(checkIn, checkOut);
  if (!(nights > 0)) return "Check-out must be after check-in.";
  if (nights > maxNights) return `Stays longer than ${maxNights} nights need a quick message to us first.`;
  if (today && String(checkIn).slice(0, 10) < today) return "Check-in cannot be in the past.";
  return "";
}

/* ---------- booking reference ---------- */
export const isReference = value => {
  const ref = String(value ?? "").trim();
  return ref.length >= LIMITS.referenceLength && /^[A-Za-z0-9-]+$/.test(ref) && ref.length <= 40;
};

export const isGuestCount = (value, max = LIMITS.guestsMax) => {
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= max;
};
