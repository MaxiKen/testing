import { neon } from "@neondatabase/serverless";
import { recordActivity } from "./_lib/activity.mjs";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { notifyPaymentConfirmed } from "./_lib/notifications.mjs";

export default async (req) => {
  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  const secretKey = process.env.PAYSTACK_SECRET_KEY || "";
  if (!secretKey) return badRequest("Payments aren't available right now. Please try again later.", 500);

  const url = new URL(req.url);
  const reference = url.searchParams.get("reference");
  if (!reference) return badRequest("Provide ?reference=... to verify payment.");

  try {
    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.status) {
      return badRequest(data.message || "Could not verify Paystack transaction.", res.status || 502);
    }

    const tx = data.data;
    const paid = tx.status === "success";
    const failed = tx.status === "failed";

    if (paid || failed) {
      const dbUrl = getDatabaseUrl();
      if (dbUrl) {
        try {
          const sql = neon(dbUrl);
          const bookingRef = tx.metadata?.bookingReference || reference;
          const paidAmountNaira = Number(tx.amount || 0) / 100;
          // Safe on older databases: create the timestamp columns if missing.
          try {
            await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paystack_ref TEXT`;
            await sql`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ`;
          } catch {}
          const paidAt = tx.paid_at ? new Date(tx.paid_at).toISOString() : new Date().toISOString();
          if (paid) {
            /* Snapshot before confirming: the WhatsApp payment message is
               sent only on the unpaid → confirmed change, so the guest gets
               it once even though both this verify call and the Paystack
               webhook confirm the same payment. */
            const beforeRows = await sql`
              SELECT * FROM bookings
              WHERE UPPER(reference) = UPPER(${bookingRef}) OR notes LIKE ${"%[paystack_ref:" + reference + "]%"}
              LIMIT 1
            `;
            const bookingBefore = beforeRows[0] || null;
            // Only confirm if the Paystack-verified amount covers the booking total
            await sql`
              UPDATE bookings
              SET status = 'confirmed',
                  paid_at = COALESCE(paid_at, ${paidAt}::timestamptz),
                  paystack_ref = COALESCE(paystack_ref, ${reference}),
                  expires_at = NULL
              WHERE (UPPER(reference) = UPPER(${bookingRef}) OR notes LIKE ${"%[paystack_ref:" + reference + "]%"})
                AND (total_amount IS NULL OR ${paidAmountNaira} >= total_amount)
            `;
            /* One line in Admin → Activity log, with the amount that was
               actually verified (not the amount the browser claimed). */
            await recordActivity(sql, {
              type: "payment",
              detail: `Paid ${tx.currency || "NGN"} ${paidAmountNaira.toLocaleString("en-NG")} · ${bookingRef}`,
              path: "/pages/booking-success.html",
              meta: {
                reference, bookingReference: bookingRef, amount: paidAmountNaira,
                currency: tx.currency || "NGN", channel: tx.channel || "", paidAt,
              },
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

    return json({
      ok: true,
      paid,
      status: tx.status,
      reference: tx.reference,
      amount: (tx.amount || 0) / 100,
      currency: tx.currency,
      paidAt: tx.paid_at,
    });
  } catch (err) {
    console.error(err);
    return badRequest("Paystack verification failed.", 502);
  }
};
