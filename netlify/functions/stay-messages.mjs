/* Scheduled daily stay messages.
 *
 * Netlify runs this once a day (08:00 UTC ≈ 09:00 in Abuja): every guest
 * currently in-house gets that day's message on their preferred channel —
 * a welcome on check-in day (from 2:00 PM), a comfort check-in on each
 * following day, and a thank-you/check-out note (by 12:00 PM) on departure
 * day. runStayMessages() in _lib/notifications.mjs owns the details
 * (claim-before-send dedupe in stay_notifications); this file is only the
 * clock. Manual runs return the same summary JSON. */

import { lagosToday } from "./_lib/dates.mjs";
import { badRequest, json } from "./_lib/env.mjs";
import { runStayMessages } from "./_lib/notifications.mjs";

export default async () => {
  try {
    const summary = await runStayMessages({ today: lagosToday() });
    return json({ ok: true, summary });
  } catch (err) {
    console.error("stay-messages:", err);
    return badRequest("Stay messages could not run.", 500);
  }
};

export const config = { schedule: "0 8 * * *" };
