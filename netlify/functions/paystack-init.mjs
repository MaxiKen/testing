import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";

export default async (req) => {
  if (req.method !== "POST") return badRequest("Method not allowed.", 405);

  const secretKey = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secretKey) return badRequest("PAYSTACK_SECRET_KEY is not configured.", 500);

  const body = await req.json().catch(() => null);
  if (!body || !body.email) {
    return badRequest("email is required.");
  }

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);
  if (!body.bookingReference) {
    return badRequest("bookingReference is required to initialize payment.");
  }

  let chargeAmount = 0;
  try {
    const sql = neon(dbUrl);
    const rows = await sql`
      SELECT total_amount FROM bookings
      WHERE UPPER(reference) = UPPER(${body.bookingReference})
      LIMIT 1
    `;
    if (!rows.length) {
      return badRequest("Booking reference not found.", 404);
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
        email: String(body.email).trim(),
        amount: amountKobo,
        currency: body.currency || "NGN",
        reference,
        callback_url: callbackUrl,
        metadata: body.metadata || { bookingReference: reference },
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
