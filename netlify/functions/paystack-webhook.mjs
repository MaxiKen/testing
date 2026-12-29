import { neon } from "@neondatabase/serverless";
import { recordActivity } from "./_lib/activity.mjs";
import crypto from "node:crypto";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { notifyPaymentConfirmed } from "./_lib/notifications.mjs";

export default async (req) => {
  if (req.method !== "POST") return badRequest("Method not allowed.", 405);

  const secretKey = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secretKey) return badRequest("Payments aren't available right now. Please try again later.", 500);

  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature") || "";
  const expected = crypto.createHmac("sha512", secretKey).update(rawBody).digest("hex");

  if (!signature || signature !== expected) {
    return badRequest("Invalid Paystack signature.", 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return badRequest("Invalid JSON payload.");
  }

  if ((event.event === "charge.success" || event.event === "charge.failed") && event.data) {
    const tx = event.data;
    const reference = tx.reference;
    const bookingRef = tx.metadata?.bookingReference || reference;
    const nextStatus = event.event === "charge.success" ? "confirmed" : "cancelled";

    const dbUrl = getDatabaseUrl();
    if (dbUrl) {
      try {
        const sql = neon(dbUrl);
        if (event.event === "charge.success") {
          const paidAmountNaira = Number(tx.amount || 0) / 100;
          const paidAt = tx.paid_at ? new Date(tx.paid_at).toISOString() : new Date().toISOString();
          // Make sure the payment timestamp columns exist, then record the moment.
          try {
            await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paystack_ref TEXT`;
            await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`;
          } catch {}
          /* Snapshot before confirming, so the WhatsApp payment message goes
             out only on the unpaid → confirmed change and duplicates neither
             this webhook nor the verify endpoint. */
          const beforeRows = await sql`
            SELECT * FROM bookings
            WHERE UPPER(reference) = UPPER(${bookingRef}) OR notes LIKE ${"%[paystack_ref:" + reference + "]%"}
            LIMIT 1
          `;
          const bookingBefore = beforeRows[0] || null;
          await sql`
            UPDATE bookings
            SET status = 'confirmed',
                paid_at = COALESCE(paid_at, ${paidAt}::timestamptz),
                paystack_ref = COALESCE(paystack_ref, ${reference}),
                expires_at = NULL
            WHERE (UPPER(reference) = UPPER(${bookingRef}) OR notes LIKE ${"%[paystack_ref:" + reference + "]%"})
              AND (total_amount IS NULL OR ${paidAmountNaira} >= total_amount)
          `;
          await recordActivity(sql, {
            type: "payment",
            detail: `Paid ${tx.currency || "NGN"} ${paidAmountNaira.toLocaleString("en-NG")} · ${bookingRef} (webhook)`,
            path: "/api/paystack/webhook",
            meta: { reference, bookingReference: bookingRef, amount: paidAmountNaira, currency: tx.currency || "NGN", source: "webhook" },
          });
          if (bookingBefore && !bookingBefore.paid_at && bookingBefore.status !== "confirmed") {
            await notifyPaymentConfirmed(bookingBefore, { amount: paidAmountNaira, currency: tx.currency || "NGN" });
          }
        } else {
          await sql`
            UPDATE bookings
            SET status = 'cancelled', expires_at = NULL
            WHERE UPPER(reference) = UPPER(${bookingRef}) OR notes LIKE ${"%[paystack_ref:" + reference + "]%"}
          `;
        }
      } catch {}
    }
  }

  return json({ ok: true, received: true });
};
