/* Guest notifications across three channels, one of them chosen by the guest.
 *
 *   whatsapp — Sendchamp (the Meta Business Platform underneath)
 *   sms      — Sendchamp, transactional (DND) route
 *   email     — Brevo, still a placeholder until BREVO_API_KEY is set
 *
 * A guest's choice lives on user_profiles.notification_preference and is set on
 * the account page, so it can change at any time without touching the booking.
 * Until a channel is configured its sends are quiet no-ops, and a failure on
 * any channel must never throw into the booking or payment that triggered it.
 *
 * The owner always gets a short alert on the number in Admin → Site Settings,
 * falling back to WHATSAPP_OWNER_PHONE.
 */

import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, getEmailConfig, getSendchampConfig } from "./env.mjs";
import {
  bookingEmailSubject,
  bookingText,
  formatMessageDate,
  otpEmailText,
  otpText,
  ownerText,
  bookingTemplateParams,
} from "./messages.mjs";
import { normalizeSendchampPhone, sendSms, sendWhatsAppTemplate, sendWhatsAppText } from "./sendchamp.mjs";

const CHECK_IN_TIME = "2:00 PM";
const CHECK_OUT_TIME = "12:00 PM";

export const CHANNELS = ["whatsapp", "sms", "email"];

export function isChannel(value) {
  return CHANNELS.includes(String(value || ""));
}

/* ---------- email via Brevo (placeholder until BREVO_API_KEY is set) ---------- */

const SEND_TIMEOUT_MS = 8000;

export async function sendEmailMessage({ to, subject, text, html } = {}, opts = {}) {
  const cfg = opts.config || getEmailConfig();
  const destination = String(to ?? "").trim();
  if (!destination) return { ok: false, skipped: true, reason: "no_email", channel: "email" };
  if (!cfg.apiKey) return { ok: false, skipped: true, reason: "brevo_not_configured", channel: "email" };

  const doFetch = opts.fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await doFetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": cfg.apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: cfg.senderName, email: cfg.senderEmail },
        to: [{ email: destination }],
        subject: String(subject ?? "Mosphat Luxury Apartment"),
        textContent: String(text ?? ""),
        ...(html ? { htmlContent: String(html) } : {}),
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = data?.message || `Brevo returned HTTP ${res.status}`;
      console.warn("email send failed:", res.status, message);
      return { ok: false, skipped: false, channel: "email", status: res.status, error: message };
    }
    return { ok: true, skipped: false, channel: "email", status: res.status, id: data?.messageId || null };
  } catch (err) {
    console.warn("email send failed:", err?.name === "AbortError" ? "timed out" : err?.message || err);
    return { ok: false, skipped: false, channel: "email", error: err?.name === "AbortError" ? "Email request timed out." : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

export { bookingEmailSubject };
export { otpEmailText };

/* ---------- routing: the guest's preferred channel ---------- */

function openSql(opts = {}) {
  if (opts.sql) return opts.sql;
  const dbUrl = getDatabaseUrl();
  return dbUrl ? neon(dbUrl) : null;
}

/* Phone first, always. The booking carries a phone number; the profile carries
   the preference and the optional email used for receipts. */
export async function resolveGuestRoute(booking = {}, opts = {}) {
  const fallback = {
    channel: "whatsapp",
    email: String(booking.guest_email || booking.guestEmail || "").trim(),
    phone: booking.guest_phone || booking.guestPhone || "",
    preference: "whatsapp",
  };
  try {
    if (opts.lookupProfile) {
      const profile = await opts.lookupProfile(booking);
      if (!profile) return fallback;
      const preference = isChannel(profile.notification_preference) ? profile.notification_preference : "whatsapp";
      return {
        channel: preference,
        email: String(profile.email || fallback.email || "").trim(),
        phone: profile.phone || fallback.phone,
        preference,
      };
    }
    const sql = openSql(opts);
    if (!sql || (!booking.user_id && !booking.guest_phone && !booking.guestPhone)) return fallback;

    const rows = await sql`
      SELECT notification_preference, email, phone FROM user_profiles
      WHERE (${booking.user_id || null} IS NOT NULL AND user_id = ${booking.user_id || null})
         OR (${booking.guest_phone || booking.guestPhone || null} IS NOT NULL
             AND phone = ${booking.guest_phone || booking.guestPhone || null})
      LIMIT 1
    `;
    if (!rows.length) return fallback;
    const profile = rows[0];
    const preference = isChannel(profile.notification_preference) ? profile.notification_preference : "whatsapp";
    return {
      channel: preference,
      email: String(profile.email || fallback.email || "").trim(),
      phone: profile.phone || fallback.phone,
      preference,
    };
  } catch {
    return fallback;
  }
}

/* The admin-set WhatsApp number (Admin → Site Settings), digits only. */
export async function resolveAdminPhone(opts = {}) {
  try {
    if (opts.lookupAdminPhone) return normalizeSendchampPhone(await opts.lookupAdminPhone());
    const sql = openSql(opts);
    if (!sql) return "";
    const rows = await sql`
      SELECT settings->>'whatsapp' AS whatsapp FROM site_settings WHERE id = 'default' LIMIT 1
    `;
    return normalizeSendchampPhone(rows[0]?.whatsapp || "");
  } catch {
    return "";
  }
}

/* Kept under the old name so nothing importing it breaks. */
export const resolveAdminWhatsAppPhone = resolveAdminPhone;

async function notifyOwnerCopy(kind, booking, opts, ownerPhone) {
  const phone = normalizeSendchampPhone(ownerPhone || opts.ownerPhone || getSendchampConfig().ownerPhone);
  if (!phone) return null;
  try {
    return await sendWhatsAppText({ to: phone, text: ownerText(kind, booking, opts) }, opts);
  } catch {
    return { ok: false, skipped: false, error: "owner notification failed" };
  }
}

/* A booking notification on WhatsApp: the approved template when its code is
   configured (the only thing that delivers outside the 24-hour window),
   otherwise plain text with the same words. */
async function sendBookingWhatsApp(kind, booking, opts = {}) {
  const cfg = opts.config || getSendchampConfig();
  const phone = normalizeSendchampPhone(booking.guest_phone || booking.guestPhone);
  if (!phone) return { ok: false, skipped: true, reason: "no_guest_phone", channel: "whatsapp" };

  const templateCode = opts.templateCode ?? cfg.templates?.[TEMPLATE_KEY[kind]] ?? "";
  const result = templateCode
    ? await sendWhatsAppTemplate({
      to: phone,
      templateCode,
      params: bookingTemplateParams(booking, opts),
    }, opts)
    : await sendWhatsAppText({ to: phone, text: bookingText(kind, booking, opts) }, opts);

  return { ...result, channel: "whatsapp" };
}

async function sendBookingSms(kind, booking, opts = {}) {
  const phone = normalizeSendchampPhone(booking.guest_phone || booking.guestPhone);
  if (!phone) return { ok: false, skipped: true, reason: "no_guest_phone", channel: "sms" };
  const result = await sendSms({ to: phone, text: bookingText(kind, booking, opts) }, opts);
  return { ...result, channel: "sms" };
}

const TEMPLATE_KEY = {
  booking_created: "bookingCreated",
  payment_confirmed: "paymentConfirmed",
  booking_cancelled: "bookingCancelled",
  check_in: "checkIn",
  stay: "stay",
  check_out: "checkOut",
};

/* One entry point for booking/payment events, on the guest's channel. */
export async function notifyBookingEvent(kind, booking = {}, opts = {}) {
  try {
    const route = opts.route || await resolveGuestRoute(booking, opts);
    const ownerPhone = await resolveAdminPhone(opts);
    const sendOpts = { ...opts, ...(ownerPhone ? { ownerPhone } : {}) };

    let result;
    if (route.channel === "email" && route.email) {
      result = await sendEmailMessage({
        to: route.email,
        subject: bookingEmailSubject(kind, booking, { checkInTime: CHECK_IN_TIME, checkOutTime: CHECK_OUT_TIME }),
        text: bookingText(kind, booking, opts),
      }, opts);
    } else if (route.channel === "sms") {
      result = await sendBookingSms(kind, booking, sendOpts);
    } else {
      result = await sendBookingWhatsApp(kind, booking, sendOpts);
    }

    /* The owner alert is WhatsApp whatever the guest chose: it is the owner's
       own phone, not the guest's. */
    const owner = await notifyOwnerCopy(kind, booking, sendOpts, ownerPhone);
    return { ...result, owner };
  } catch (err) {
    console.warn("notification routing failed:", err?.message || err);
    return { ok: false, skipped: false, channel: "whatsapp", error: String(err?.message || err) };
  }
}

export function notifyBookingCreated(booking, opts = {}) {
  return notifyBookingEvent("booking_created", booking, opts);
}
export function notifyPaymentConfirmed(booking, opts = {}) {
  return notifyBookingEvent("payment_confirmed", booking, opts);
}
export function notifyBookingCancelled(booking, opts = {}) {
  return notifyBookingEvent("booking_cancelled", booking, opts);
}
export function notifyStayMessage(booking, kind, opts = {}) {
  return notifyBookingEvent(kind, booking, opts);
}

/* ---------- OTP delivery ---------- */

/* WhatsApp is the default because it is the channel this site's guests already
   use to reach the owner; SMS is the fallback a guest can switch to, and email
   works only for an account that has added one. */
export async function sendOtpMessage({ channel = "whatsapp", destination, name = "", code, expiresMinutes = 10 } = {}, opts = {}) {
  try {
    if (channel === "email") {
      return await sendEmailMessage({
        to: destination,
        subject: "Your Mosphat verification code",
        text: otpEmailText(code, { name, expiresMinutes }),
      }, opts);
    }
    if (channel === "sms") {
      return await sendSms({ to: destination, text: otpText(code, { name, expiresMinutes }) }, opts);
    }
    const cfg = opts.config || getSendchampConfig();
    const templateCode = opts.templateCode ?? cfg.templates?.otp ?? "";
    const result = templateCode
      ? await sendWhatsAppTemplate({ to: destination, templateCode, params: [String(code)] }, opts)
      : await sendWhatsAppText({ to: destination, text: otpText(code, { name, expiresMinutes }) }, opts);
    return { ...result, channel: "whatsapp" };
  } catch (err) {
    return { ok: false, skipped: false, channel, error: String(err?.message || err) };
  }
}

/* ---------- stay lifecycle: check-in day, each day of the stay, check-out ---------- */

export function stayMessageKindForDate(booking = {}, today) {
  const status = String(booking.status || "");
  if (status === "cancelled" || status === "completed") return null;
  const checkIn = formatMessageDate(booking.check_in || booking.checkIn);
  const checkOut = formatMessageDate(booking.check_out || booking.checkOut);
  if (!today || checkIn === "—" || checkOut === "—") return null;
  if (today < checkIn || today > checkOut) return null;
  if (today === checkOut) return "check_out";
  if (today === checkIn) return "check_in";
  return "stay";
}

export function stayMessageText(booking = {}, kind, { ownerPhone = "" } = {}) {
  const base = bookingText(kind, booking);
  const owner = normalizeSendchampPhone(ownerPhone);
  return owner ? `${base}\nMessage us anytime: https://wa.me/${owner}` : base;
}

export async function ensureStayNotificationsTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS stay_notifications (
      id TEXT PRIMARY KEY,
      booking_reference TEXT NOT NULL,
      kind TEXT NOT NULL,
      for_date DATE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (booking_reference, kind, for_date)
    )
  `;
}

async function sendStayMessageDefault(booking, kind, opts) {
  const route = await resolveGuestRoute(booking, opts);
  const ownerPhone = await resolveAdminPhone(opts);
  if (route.channel === "email" && route.email) {
    return sendEmailMessage({
      to: route.email,
      subject: bookingEmailSubject(kind, booking, { checkInTime: CHECK_IN_TIME, checkOutTime: CHECK_OUT_TIME }),
      text: stayMessageText(booking, kind, { ownerPhone }),
    }, opts);
  }
  return notifyBookingEvent(kind, booking, { ...opts, route: { ...route, channel: route.channel === "sms" ? "sms" : "whatsapp" } });
}

/* Daily run (scheduled function): one message per booking per day, claimed
   in stay_notifications first so a retry or a double-run cannot message the
   guest twice. A failed send releases its claim for the next run. */
export async function runStayMessages(opts = {}) {
  const today = opts.today;
  if (!today) throw new Error("runStayMessages requires today (YYYY-MM-DD, Abuja)");
  const sql = opts.sql || openSql(opts);

  const listDue = opts.listDueBookings || (async () => {
    if (!sql) return [];
    return sql`
      SELECT * FROM bookings
      WHERE status IN ('confirmed', 'checked_in')
        AND check_in <= ${today}::date AND check_out >= ${today}::date
      ORDER BY check_in ASC
    `;
  });
  const claim = opts.claimStayMessage || (async (booking, kind) => {
    if (!sql) return true;
    await ensureStayNotificationsTable(sql);
    const rows = await sql`
      INSERT INTO stay_notifications (id, booking_reference, kind, for_date)
      VALUES (${`${booking.reference}:${kind}:${today}`}, ${booking.reference}, ${kind}, ${today}::date)
      ON CONFLICT (booking_reference, kind, for_date) DO NOTHING
      RETURNING id
    `;
    return rows.length > 0;
  });
  const release = opts.releaseStayMessage || (async (booking, kind) => {
    if (!sql) return;
    try {
      await sql`
        DELETE FROM stay_notifications
        WHERE booking_reference = ${booking.reference} AND kind = ${kind} AND for_date = ${today}::date
      `;
    } catch {}
  });
  const send = opts.sendStayMessage || ((booking, kind) => sendStayMessageDefault(booking, kind, opts));

  const summary = { today, sent: [], failed: [], alreadySent: [] };
  for (const booking of await listDue()) {
    const kind = stayMessageKindForDate(booking, today);
    if (!kind) continue;
    let claimed = false;
    try {
      claimed = await claim(booking, kind);
    } catch {
      claimed = false;
    }
    if (!claimed) {
      summary.alreadySent.push(booking.reference);
      continue;
    }
    const result = await send(booking, kind).catch(err => ({ ok: false, error: String(err?.message || err) }));
    if (result?.ok) {
      summary.sent.push({ reference: booking.reference, kind });
    } else if (result?.skipped) {
      /* Channel not configured yet: keep the claim so enabling it later does
         not blast today's messages twice; it is logged, not sent. */
      summary.alreadySent.push(booking.reference);
    } else {
      summary.failed.push({ reference: booking.reference, kind, error: result?.error || "send failed" });
      await release(booking, kind).catch(() => {});
    }
  }
  return summary;
}
