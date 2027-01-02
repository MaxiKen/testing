/* What we say, with no idea how it is delivered.
 *
 * This file is the product copy and the parameter order that the approved
 * templates expect — nothing here talks to a network. It used to live inside
 * the Meta client; keeping it separate is what let us swap the provider
 * (Meta → Sendchamp) without rewriting a single guest-facing sentence, and it
 * is why the wording can be unit-tested without mocking an HTTP call.
 */

/* A template parameter must never be empty — Meta refuses the message and
   Sendchamp passes that refusal straight back — so blanks become an em dash. */
export function paramText(value, fallback = "—") {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text || fallback;
}

export function formatMessageDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "—" : value.toISOString().slice(0, 10);
  }
  const match = String(value ?? "").match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : paramText(value);
}

export function formatMessageMoney(amount, currency = "NGN") {
  const value = Number(amount);
  const cur = paramText(currency || "NGN", "NGN");
  if (!Number.isFinite(value)) return `${cur} —`;
  return `${cur} ${value.toLocaleString("en-NG")}`;
}

/* The order is fixed by the approved templates:
   {{1}} guest name · {{2}} reference · {{3}} check-in · {{4}} check-out ·
   {{5}} amount. Change this and the templates must be re-approved. */
export function bookingTemplateParams(booking = {}, { amount, currency } = {}) {
  return [
    paramText(booking.guest_name || booking.guestName || "Guest", "Guest"),
    paramText(booking.reference || "—"),
    formatMessageDate(booking.check_in || booking.checkIn),
    formatMessageDate(booking.check_out || booking.checkOut),
    formatMessageMoney(amount ?? booking.total_amount ?? booking.totalAmount, currency || booking.currency || "NGN"),
  ];
}

export function bookingText(kind, booking = {}, { amount, currency } = {}) {
  const [name, reference, checkIn, checkOut, money] = bookingTemplateParams(booking, { amount, currency });
  if (kind === "payment_confirmed") {
    return `Hello ${name}, your payment for Mosphat Luxury Apartment booking ${reference} is confirmed.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount paid: ${money}\nWe look forward to welcoming you.`;
  }
  if (kind === "booking_cancelled") {
    return `Hello ${name}, your Mosphat Luxury Apartment booking ${reference} has been cancelled.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount: ${money}\nIf this was unexpected, please message us and we will help.`;
  }
  if (kind === "check_in") {
    return `Hello ${name}, welcome to Mosphat Luxury Apartment. Your stay ${reference} starts today — check-in is from 2:00 PM.\nCheck-out: ${checkOut} by 12:00 PM.\nSafe journey, and message us here if you need anything.`;
  }
  if (kind === "stay") {
    return `Hello ${name}, we hope you are comfortable at Mosphat Luxury Apartment (booking ${reference}). Reply here or message us if you need anything during your stay. Check-out is ${checkOut} by 12:00 PM.`;
  }
  if (kind === "check_out") {
    return `Hello ${name}, thank you for staying with Mosphat Luxury Apartment. Check-out for booking ${reference} is today by 12:00 PM. We hope you had a lovely stay — message us if you need anything as you leave.`;
  }
  return `Hello ${name}, your Mosphat Luxury Apartment booking ${reference} is reserved.\nCheck-in: ${checkIn} from 2:00 PM\nCheck-out: ${checkOut} by 12:00 PM\nAmount to pay: ${money}\nPlease complete payment to confirm your stay.`;
}

/* One short line to the owner, whatever the channel. */
export function ownerText(kind, booking = {}, { amount, currency } = {}) {
  const [, reference, checkIn, checkOut, money] = bookingTemplateParams(booking, { amount, currency });
  const label = {
    booking_created: "new booking reserved (awaiting payment)",
    payment_confirmed: "payment confirmed",
    booking_cancelled: "booking cancelled",
    check_in: "check-in day",
    stay: "during-stay check-in",
    check_out: "check-out day",
  }[kind] || kind;
  return `Mosphat alert: ${label} · ${reference} · ${paramText(booking.guest_name || booking.guestName)} · ${checkIn} → ${checkOut} · ${money}`;
}

/* The code message. Sent as a template when the Authentication template is
   configured (the only thing Meta will deliver to a number that has not
   messaged us), otherwise as plain text with the same wording. */
export function otpText(code, { name = "", expiresMinutes = 10 } = {}) {
  return `Hello ${paramText(name, "Guest")}, your Mosphat Luxury Apartment verification code is ${code}. It expires in ${expiresMinutes} minutes. Never share it with anyone — we will never ask for it.`;
}

export function bookingEmailSubject(kind, booking = {}, { checkInTime = "2:00 PM", checkOutTime = "12:00 PM" } = {}) {
  const reference = booking.reference || "";
  return {
    booking_created: `Mosphat booking ${reference} reserved — complete payment`,
    payment_confirmed: `Payment confirmed — Mosphat booking ${reference}`,
    booking_cancelled: `Mosphat booking ${reference} cancelled`,
    check_in: `Welcome to Mosphat — check-in from ${checkInTime}`,
    stay: `How is your stay? — Mosphat booking ${reference}`,
    check_out: `Check-out today by ${checkOutTime} — thank you for staying`,
  }[kind] || `Mosphat booking ${reference}`;
}

export function otpEmailText(code, { name = "", expiresMinutes = 10 } = {}) {
  return `Hello ${paramText(name, "Guest")},\n\nYour Mosphat Luxury Apartment verification code is: ${code}\n\nIt expires in ${expiresMinutes} minutes. Please enter it on the Mosphat website to verify this contact. Never share this code with anyone — we will never ask for it by phone or WhatsApp message.`;
}
