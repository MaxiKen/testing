import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { getSession, requireAdmin, requireUser } from "./_lib/auth.mjs";
import { lagosToday, addDaysISO, nightsBetween, toISODate } from "./_lib/dates.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { checkStay, isEmail, isGuestCount, isName, isNotes, normalizeEmail, parsePhoneNumber, validateGovId } from "./_lib/validate.mjs";
import { recordActivity } from "./_lib/activity.mjs";
import { notifyBookingCancelled, notifyBookingCreated } from "./_lib/notifications.mjs";

const ALLOWED_STATUSES = new Set(["pending", "confirmed", "checked_in", "completed", "cancelled"]);

async function ensureTable(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      reference TEXT UNIQUE NOT NULL,
      apartment_id TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      guest_email TEXT,
      guest_phone TEXT,
      guest_id_type TEXT,
      guest_id_number TEXT,
      check_in DATE NOT NULL,
      check_out DATE NOT NULL,
      guests INT NOT NULL DEFAULT 1,
      total_amount NUMERIC,
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT,
      user_id TEXT,
      paystack_ref TEXT,
      paid_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  /* Email stopped being the identity: the phone number is, and the email is an
     optional receipts address. Existing databases keep their rows. */
  await sql`ALTER TABLE bookings ALTER COLUMN guest_email DROP NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS bookings_phone_idx ON bookings (guest_phone)`;
  // Existing databases: add the payment timestamp columns in place.
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paystack_ref TEXT`;
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`;
  /* Every booking — and therefore every payment — belongs to a guest account. */
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id TEXT`;
  /* A pending booking holds its nights for a short while (see HOLD_MINUTES), so
     two guests cannot start paying for the same night at the same time. */
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`;
  /* The one government ID the guest showed us for this stay (NIN, voter's
     card VIN, or passport) — admin-only, redacted from public receipts. */
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_id_type TEXT`;
  await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS guest_id_number TEXT`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* How long an unpaid booking keeps its nights.

   Without this, a guest who reached Paystack and then closed the tab left the
   night looking free, and a second guest could pay for it: the first payment to
   arrive confirmed a booking that overlapped another one. A hold is cheap (a
   timestamp), needs no cron job (it is simply ignored once expired), and it is
   long enough for Paystack's checkout. */
export const HOLD_MINUTES = 20;

/* The SQL predicate that decides which rows take nights. Used by the overlap
   check here and by /api/availability, so the calendar and the booking endpoint
   can never disagree. */
export const TAKES_NIGHTS = "status IN ('confirmed', 'checked_in') OR (status = 'pending' AND expires_at > NOW())";
export { lagosToday, addDaysISO, nightsBetween, toISODate };

/* Admin blocks are stored as single days ("2026-01-01") or ranges ("a:b"/"a-b"). */
export function expandBlockedDates(list) {
  const out = new Set();
  (Array.isArray(list) ? list : []).forEach((raw) => {
    const s = String(raw || "").trim();
    if (!s) return;
    if (DATE_RE.test(s)) { out.add(s); return; }
    const m = s.match(/^(\d{4}-\d{2}-\d{2})\s*[:\u2013-]\s*(\d{4}-\d{2}-\d{2})$/);
    if (!m) return;
    let d = m[1];
    let guard = 0;
    while (d <= m[2] && guard++ < 400) { out.add(d); d = addDaysISO(d, 1); }
  });
  return out;
}

/* Same arithmetic the booking page shows, so the guest is charged exactly
   what they were quoted — but calculated here, never taken from the browser. */
export function quoteTotal(apartment, nights) {
  const extra = apartment?.data && typeof apartment.data === "object" ? apartment.data : {};
  const nightly = Number(apartment?.price_per_night ?? extra.pricePerNight ?? 0) || 0;
  const discountPercent = Number(extra.discountPercent) || 0;
  const cleaningFee = Number(extra.cleaningFee) || 0;
  const subtotal = nightly * nights;
  const discount = Math.round((subtotal * discountPercent) / 100);
  const cleaning = nights ? cleaningFee : 0;
  return { nightly, nights, subtotal, discount, cleaning, total: subtotal - discount + cleaning };
}

/* A receipt without the guest's private details: what a public reference
   lookup is allowed to show. */
export function redactBooking(row) {
  const copy = { ...row };
  delete copy.guest_email;
  delete copy.guest_phone;
  delete copy.notes;
  delete copy.user_id;
  delete copy.guest_id_type;
  delete copy.guest_id_number;
  return copy;
}

function makeReference() {
  /* 8 hex characters (4+ billion) so a booking reference cannot realistically
     be guessed by anyone trying to read someone else's receipt. */
  return "MSP-" + crypto.randomBytes(4).toString("hex").toUpperCase();
}

export default async (req) => {
  /* A guest booking a stay, cancelling one, or looking one up. Writes are
     limited harder than lookups, and a write from another site is refused. */
  const isWrite = String(req.method || "GET").toUpperCase() !== "GET";
  const limited = rateLimit(req, isWrite
    ? { name: "bookings:write", limit: 10, windowMs: 10 * 60 * 1000 }
    : { name: "bookings:read", limit: 120, windowMs: 60 * 1000 });
  if (limited) return limited;
  if (isWrite) {
    const crossSite = rejectCrossOrigin(req);
    if (crossSite) return crossSite;
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);

  const sql = neon(dbUrl);
  try {
    await ensureTable(sql);

    if (req.method === "GET") {
      const url = new URL(req.url);
      if (url.searchParams.get("all") === "1") {
        const admin = await requireAdmin(req);
        if (admin.error) return admin.error;
        const rows = await sql`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 200`;
        return json({ ok: true, bookings: rows });
      }

      const reference = (url.searchParams.get("reference") || "").trim();
      const phoneRaw = (url.searchParams.get("phone") || "").trim();
      const mine = url.searchParams.get("mine") === "1";

      /* The signed-in guest's own list. This is what My Bookings and the profile
         card use — no email address involved, and no way to ask for anyone
         else's rows. */
      if (mine) {
        const auth = await requireUser(req);
        if (auth.error) return badRequest("Please sign in to see your bookings.", 401);
        const userId = String(auth.profile?.user_id || auth.user.id || "");
        const accountPhone = String(auth.profile?.phone || auth.user.phone || "");
        const rows = await sql`
          SELECT * FROM bookings
          WHERE user_id = ${userId}
             OR (${accountPhone || null} IS NOT NULL AND guest_phone = ${accountPhone || null})
          ORDER BY created_at DESC
        `;
        return json({ ok: true, bookings: rows });
      }

      if (!reference && !phoneRaw) {
        return badRequest("Provide ?reference=... and ?phone=... to look up a booking.");
      }

      /* Reference + phone: the guest-facing lookup. Both must match. The phone
         number is the identity now, so this is the same secret a guest already
         uses to sign in. */
      if (reference && phoneRaw) {
        const parsedPhone = parsePhoneNumber(phoneRaw);
        if (!parsedPhone.valid) return badRequest(parsedPhone.error);
        const rows = await sql`SELECT * FROM bookings WHERE UPPER(reference) = UPPER(${reference}) ORDER BY created_at DESC`;
        if (!rows.length) return badRequest("We could not find that booking reference.", 404);
        if (String(rows[0].guest_phone || "") !== parsedPhone.e164) {
          return badRequest("That reference and phone number do not match a booking.", 403);
        }
        return json({ ok: true, bookings: rows });
      }

      /* Reference only: a public receipt. Enough to confirm a stay, never the
         guest's contact details. */
      const rows = await sql`SELECT * FROM bookings WHERE UPPER(reference) = UPPER(${reference}) ORDER BY created_at DESC`;
      return json({ ok: true, bookings: rows.map(redactBooking) });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body) return badRequest("Invalid JSON body.");

      /* A guest cancelling their own booking: the signed-in owner, or the
         matching reference + phone number, and only before the stay starts. */
      if (body.action === "cancel") {
        const reference = String(body.reference || "").trim();
        const phoneRaw = String(body.phone || "").trim();
        if (!reference) return badRequest("Provide the booking reference to cancel.");

        const found = await sql`SELECT * FROM bookings WHERE UPPER(reference) = UPPER(${reference}) LIMIT 1`;
        if (!found.length) return badRequest("We could not find that booking reference.", 404);
        const booking = found[0];

        const session = await getSession(req);
        const sessionUserId = String(session?.profile?.user_id || session?.user?.id || "");
        const sessionPhone = String(session?.profile?.phone || session?.user?.phone || "");

        let allowed = Boolean(sessionUserId && booking.user_id === sessionUserId);
        if (!allowed && phoneRaw) {
          const parsedPhone = parsePhoneNumber(phoneRaw);
          if (parsedPhone.valid && String(booking.guest_phone || "") === parsedPhone.e164) allowed = true;
        }
        if (!allowed && sessionPhone && String(booking.guest_phone || "") === sessionPhone) allowed = true;
        if (!allowed) {
          return badRequest(
            session ? "That booking isn't on your account." : "Sign in, or provide the phone number the booking was made with.",
            session ? 403 : 401,
          );
        }
        if (booking.status === "cancelled") return json({ ok: true, booking });
        if (booking.status === "completed" || booking.status === "checked_in") {
          return badRequest("This stay has already started, so it cannot be cancelled online. Please contact us.", 409);
        }
        if (toISODate(booking.check_in) <= lagosToday()) {
          return badRequest("This stay has already started, so it cannot be cancelled online. Please contact us.", 409);
        }

        const cancelled = await sql`
          UPDATE bookings SET status = 'cancelled', expires_at = NULL WHERE id = ${booking.id} RETURNING *
        `;
        await recordActivity(sql, {
          type: "cancel",
          detail: `Cancelled ${booking.reference} · ${toISODate(booking.check_in)} → ${toISODate(booking.check_out)}`,
          path: "/pages/my-bookings.html",
          actorEmail: booking.guest_email || "",
          actorName: booking.guest_name || "",
          meta: { reference: booking.reference, apartmentId: booking.apartment_id },
        });
        /* Cancellation message to the guest on their chosen channel. Never
           throws, and a no-op until the provider is configured in Netlify
           (docs/notifications.md). */
        await notifyBookingCancelled(cancelled[0]);
        return json({ ok: true, booking: cancelled[0] });
      }

      /* No account, no booking: every stay and every payment is attached to a
         real guest account, so the receipt always has an owner. */
      const auth = await requireUser(req);
      if (auth.error) {
        return json({ ok: false, error: "Create an account or log in to complete your booking.", code: "account_required" }, 401);
      }
      const accountEmail = String(auth.user.email || auth.profile?.email || "").trim().toLowerCase();
      const accountPhone = String(auth.profile?.phone || auth.user.phone || "");
      /* Phone accounts carry no email, so the phone is the identity fallback. */
      const accountId = String(auth.profile?.user_id || auth.user.id || accountPhone || accountEmail);

      const { apartmentId, guestName, guestEmail, guestPhone, checkIn, checkOut, guests, notes } = body;
      if (!apartmentId || !guestName || !checkIn || !checkOut) {
        return badRequest("Missing required booking fields.");
      }
      /* The booking belongs to the signed-in account: its phone number and its
         optional receipts address. A guest cannot book onto a different
         account's contact details. */
      if (guestEmail && accountEmail && String(guestEmail).trim().toLowerCase() !== accountEmail) {
        return json({
          ok: false,
          error: "Bookings are tied to your account. Use the details you signed in with.",
          code: "contact_mismatch",
        }, 409);
      }

      /* Shape checks come from shared/validation.mjs — the same rules the form
         uses, so the browser and the server cannot disagree about what a date,
         an email address or a guest count is. */
      const stayProblem = checkStay({ checkIn, checkOut, today: lagosToday() });
      if (stayProblem) return badRequest(stayProblem);
      const nights = nightsBetween(checkIn, checkOut);

      const guestCount = Number(guests) || 1;
      if (!isGuestCount(guestCount)) return badRequest("Enter how many guests are staying.");
      /* Email is optional now — it is a receipts address, not an identity. */
      if (guestEmail && !isEmail(guestEmail)) return badRequest("Enter a valid email address, or leave it empty.");
      if (!isName(guestName)) return badRequest("Enter the guest's full name.");
      if (!isNotes(notes)) return badRequest("Please keep special requests under 1000 characters.");

      /* Phone in any shape the form allows (+234…, 0810…, or national with a
         chosen country) — stored E.164 so WhatsApp can always reach it. */
      let guestPhoneE164 = accountPhone || null;
      if (guestPhone) {
        const parsedPhone = parsePhoneNumber(String(guestPhone), {
          ...(body.phoneDialCode ? { dialCode: String(body.phoneDialCode) } : {}),
          ...(body.phoneCountry ? { country: String(body.phoneCountry) } : {}),
        });
        if (!parsedPhone.valid) return badRequest(parsedPhone.error);
        guestPhoneE164 = parsedPhone.e164;
      }
      /* One government ID is enough (NIN, voter's card, or passport).
         Format-checked when supplied; the booking form requires it. */
      let guestId = null;
      if (body.guestIdNumber) {
        const checkedId = validateGovId(String(body.guestIdType || ""), String(body.guestIdNumber));
        if (!checkedId.valid) return badRequest(checkedId.error);
        guestId = { type: String(body.guestIdType), number: checkedId.normalized };
      }
      const notificationPreference = ["whatsapp", "sms", "email"].includes(body.notificationPreference)
        ? body.notificationPreference
        : null;

      /* Every message goes to a phone number, so there must be one. */
      if (!guestPhoneE164) {
        return badRequest("Add your WhatsApp number to your account before booking.");
      }

      /* The price comes from the apartment row, never from the browser. */
      const aptRows = await sql`
        SELECT id, price_per_night, max_guests, data FROM apartments WHERE id = ${apartmentId} LIMIT 1
      `;
      if (!aptRows.length) return badRequest("That apartment could not be found.", 404);
      const apt = aptRows[0];
      const aptExtra = apt.data && typeof apt.data === "object" ? apt.data : {};
      if (aptExtra.available === false) {
        return badRequest("This apartment is not taking bookings at the moment.", 409);
      }
      const maxGuests = Number(apt.max_guests ?? aptExtra.maxGuests ?? 1) || 1;
      if (guestCount > maxGuests) {
        return badRequest(`This apartment sleeps up to ${maxGuests} guest${maxGuests === 1 ? "" : "s"}.`);
      }
      const blocked = expandBlockedDates(aptExtra.blockedDates);
      for (let i = 0; i < nights; i++) {
        const night = addDaysISO(checkIn, i);
        if (blocked.has(night)) {
          return badRequest(`The night of ${night} is not available. Please choose different dates.`, 409);
        }
      }
      const priced = quoteTotal(apt, nights);
      if (!(priced.total > 0)) {
        return badRequest("This apartment's price is not set up yet. Please contact us to book.", 409);
      }

      /* Prevent double-booking: confirmed stays, stays in progress, and other
         guests' unpaid holds all take their nights. */
      const overlap = await sql`
        SELECT reference FROM bookings
        WHERE apartment_id = ${apartmentId}
          AND (${sql.unsafe(TAKES_NIGHTS)})
          AND check_in < ${checkOut}::date
          AND check_out > ${checkIn}::date
        LIMIT 1
      `;
      if (overlap.length) {
        return badRequest("Sorry, this apartment is already booked for those dates. Please pick different dates.", 409);
      }

      const id = crypto.randomUUID();
      const reference = body.reference || makeReference();

      const rows = await sql`
        INSERT INTO bookings (id, reference, apartment_id, guest_name, guest_email, guest_phone, guest_id_type, guest_id_number, check_in, check_out, guests, total_amount, notes, user_id, expires_at)
        VALUES (${id}, ${reference}, ${apartmentId}, ${guestName}, ${guestEmail ? normalizeEmail(guestEmail) : null}, ${guestPhoneE164}, ${guestId?.type || null}, ${guestId?.number || null}, ${checkIn}, ${checkOut}, ${guestCount}, ${priced.total}, ${notes || null}, ${accountId}, NOW() + (${HOLD_MINUTES} || ' minutes')::interval)
        RETURNING *
      `;
      /* Keep the guest profile in step with this booking: phone and
         notification channel (best-effort — the booking itself already
         stands, and edit-profile can complete it later). The government
         ID stays on the booking row only; it is never copied here. */
      try {
        await sql`
          UPDATE user_profiles
          SET phone = COALESCE(${guestPhoneE164}, phone),
              notification_preference = COALESCE(${notificationPreference}, notification_preference),
              updated_at = NOW()
          WHERE user_id = ${accountId}
            AND NOT EXISTS (
              SELECT 1 FROM user_profiles p
              WHERE p.phone = ${guestPhoneE164} AND p.user_id <> ${accountId}
            )
        `;
      } catch {}
      /* The owner sees this in Admin → Activity log. Failure to log can never
         fail the booking (recordActivity swallows its own errors). */
      await recordActivity(sql, {
        type: "booking",
        detail: `Booked ${nights} night${nights === 1 ? "" : "s"} · ${checkIn} → ${checkOut} · NGN ${priced.total} · ${reference}`,
        path: "/pages/booking.html",
        actorEmail: guestEmail ? normalizeEmail(guestEmail) : "",
        actorName: guestName,
        meta: { reference, apartmentId, checkIn, checkOut, nights, total: priced.total, guests: guestCount },
      });
      /* WhatsApp "booking reserved" to the guest at checkout. The hold has
         just started, so this is also the message that tells the guest to
         finish paying. Never throws; skipped quietly when the guest gave no
         phone number or WhatsApp is not configured yet. */
      await notifyBookingCreated(rows[0]);

      return json({ ok: true, booking: rows[0], quoted: priced }, 201);
    }

    // Admin-only mutations
    const admin = await requireAdmin(req);
    if (admin.error) return admin.error;

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => null);
      if (!body || !body.id || !body.status) {
        return badRequest("Provide id and status.");
      }
      if (!ALLOWED_STATUSES.has(body.status)) {
        return badRequest("Invalid booking status.");
      }
      const beforeRows = await sql`SELECT status FROM bookings WHERE id = ${body.id} LIMIT 1`;
      const rows = await sql`
        UPDATE bookings SET status = ${body.status} WHERE id = ${body.id} RETURNING *
      `;
      if (!rows.length) return badRequest("Booking not found.", 404);
      /* An admin cancelling a booking tells the guest on WhatsApp too —
         once, on the change, not on every repeat PATCH. */
      if (body.status === "cancelled" && beforeRows[0]?.status !== "cancelled") {
        await notifyBookingCancelled(rows[0]);
      }
      return json({ ok: true, booking: rows[0] });
    }

    if (req.method === "DELETE") {
      const url = new URL(req.url);
      const id = url.searchParams.get("id");
      if (!id) return badRequest("Provide ?id=... to delete a booking.");
      const rows = await sql`DELETE FROM bookings WHERE id = ${id} RETURNING id`;
      if (!rows.length) return badRequest("Booking not found.", 404);
      return json({ ok: true, deleted: rows[0].id });
    }

    return badRequest("Method not allowed.", 405);
  } catch (err) {
    console.error("bookings:", err);
    return badRequest("Something went wrong on our side. Please try again.", 500);
  }
};
