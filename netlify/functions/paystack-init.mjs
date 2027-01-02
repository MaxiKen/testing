import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { requireUser } from "./_lib/auth.mjs";
import { normalizeSendchampPhone } from "./_lib/sendchamp.mjs";

/* Older phone accounts were stored with a placeholder address so that columns
   that used to be NOT NULL still worked. It must never be used for receipts. */
const SYNTH_EMAIL_SUFFIX = "@phone.mosphat.com.ng";
const isSyntheticEmail = (value) => String(value || "").trim().toLowerCase().endsWith(SYNTH_EMAIL_SUFFIX);

export default async (req) => {
  if (req.method !== "POST") return badRequest("Method not allowed.", 405);

  const secretKey = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secretKey) return badRequest("Payments aren't available right now. Please try again later.", 500);

  const body = await req.json().catch(() => null);
  if (!body) return badRequest("Invalid JSON body.");

  /* A payment is only ever started for a signed-in guest, and only for a
     booking that belongs to that account. */
  const auth = await requireUser(req);
  if (auth.error) {
    return json({ ok: false, error: "Create an account or log in to pay for your booking.", code: "account_required" }, 401);
  }
  /* Phone is the identity now, so an account may have no email at all. */
  const accountEmail = String(auth.user.email || "").trim().toLowerCase();
  const accountPhone = normalizeSendchampPhone(auth.profile?.phone || auth.user.phone || "");
  const accountId = String(auth.profile?.user_id || auth.user.id || accountPhone || accountEmail);

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("This isn't available right now. Please try again later.", 500);
  if (!body.bookingReference) {
    return badRequest("bookingReference is required to initialize payment.");
  }

  let chargeAmount = 0;
  let bookingEmail = "";
  let bookingPhone = null;
  try {
    const sql = neon(dbUrl);
    const rows = await sql`
      SELECT total_amount, guest_email, guest_phone, user_id FROM bookings
      WHERE UPPER(reference) = UPPER(${body.bookingReference})
      LIMIT 1
    `;
    if (!rows.length) {
      return badRequest("Booking reference not found.", 404);
    }
    /* Bookings written before accounts existed have no user_id: those fall back
       to the contact on the booking, which must still be the signed-in account.
       An empty-to-empty match is never ownership. */
    const ownerId = String(rows[0].user_id || "");
    bookingEmail = String(rows[0].guest_email || "").trim().toLowerCase();
    bookingPhone = normalizeSendchampPhone(rows[0].guest_phone);
    let owns = false;
    if (ownerId) owns = ownerId === accountId;
    else if (bookingPhone && accountPhone) owns = bookingPhone === accountPhone;
    else if (bookingEmail && accountEmail) owns = bookingEmail === accountEmail;
    if (!owns) {
      return json({ ok: false, error: "This booking belongs to a different account. Sign in with the account that made it.", code: "not_your_booking" }, 403);
    }
    if (rows[0].total_amount != null && Number(rows[0].total_amount) > 0) {
      chargeAmount = Number(rows[0].total_amount);
    }
  } catch (err) {
    console.error(err);
    return badRequest("Could not verify booking amount.", 500);
  }

  const amountKobo = Math.round(chargeAmount * 100);
  if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
    return badRequest("Invalid payment amount.");
  }

  /* Paystack insists on a billing email even when the guest never gave one.
     Prefer a real address, then the one typed on this booking, then a
     placeholder derived from the phone number so the charge still works. */
  const billingEmail = (() => {
    if (accountEmail && !isSyntheticEmail(accountEmail)) return accountEmail;
    if (bookingEmail && !isSyntheticEmail(bookingEmail)) return bookingEmail;
    if (accountEmail) return accountEmail;
    if (bookingEmail) return bookingEmail;
    return `${accountPhone || "guest"}@no-email.mosphat.com.ng`;
  })();

  const reference = body.reference || ("MSP-" + crypto.randomBytes(4).toString("hex").toUpperCase());
  const url = new URL(req.url);
  const callbackUrl = body.callbackUrl || `${url.origin}/pages/booking-success.html?reference=${encodeURIComponent(reference)}`;

  try {
    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: billingEmail,
        amount: amountKobo,
        currency: body.currency || "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: {
          ...(body.metadata || {}),
          bookingReference: body.bookingReference,
          accountId,
          accountEmail: billingEmail,
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.status) {
      return badRequest(data.message || "Paystack initialization failed.", res.status || 502);
    }

    const dbUrl = getDatabaseUrl();
    if (dbUrl && body.bookingReference) {
      try {
        const sql = neon(dbUrl);
        await sql`
          UPDATE bookings
          SET notes = COALESCE(notes, '') || ' [paystack_ref:' || ${reference} || ']'
          WHERE UPPER(reference) = UPPER(${body.bookingReference})
        `;
      } catch {}
    }

    return json({
      ok: true,
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      reference: data.data.reference,
    });
  } catch (err) {
    console.error(err);
    return badRequest("Paystack request failed.", 502);
  }
};
