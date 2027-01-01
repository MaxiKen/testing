/* WhatsApp Business Cloud API webhook — the Meta "Callback URL".
 *
 * Paste this URL into Meta (App → WhatsApp → Configuration → Webhook):
 *
 *     https://mosphat.com.ng/api/whatsapp/webhook
 *
 * Meta proves the URL is really ours before it will subscribe it:
 *
 *   GET ?hub.mode=subscribe&hub.verify_token=<token>&hub.challenge=<random>
 *
 * We must answer 200 with the challenge verbatim — but only when the token
 * matches WHATSAPP_VERIFY_TOKEN in Netlify exactly. The ready-to-paste token
 * is in docs/whatsapp.md.
 *
 * After that, Meta POSTs events here (guest replies and delivery receipts
 * for the booking/payment notifications). Those POSTs are signed:
 * X-Hub-Signature-256 is HMAC-SHA256(raw body, WHATSAPP_APP_SECRET). When an
 * app secret is configured, an unsigned or badly signed body is refused;
 * every valid event is answered 200 quickly because Meta retries anything
 * else. Incoming guest messages and failed deliveries are written to the
 * Admin → Activity log (type "whatsapp") — a failed log write must never
 * change the 200, or Meta will redeliver the same event over and over. */

import { neon } from "@neondatabase/serverless";
import { recordActivity } from "./_lib/activity.mjs";
import { getDatabaseUrl, getWhatsAppConfig } from "./_lib/env.mjs";
import { rateLimit } from "./_lib/guard.mjs";
import { parseWebhookPayload, timingSafeTextEqual, verifyWhatsAppSignature } from "./_lib/whatsapp.mjs";

function textResponse(body, status = 200) {
  return new Response(String(body), {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

async function logEvent(event) {
  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return;
  try {
    const sql = neon(dbUrl);
    if (event.kind === "message") {
      const who = event.profileName || event.from;
      await recordActivity(sql, {
        type: "whatsapp",
        detail: `WhatsApp message from ${who}${event.text ? `: ${event.text}` : ""}`.slice(0, 300),
        path: "/api/whatsapp/webhook",
        actorName: event.profileName || "",
        meta: { messageId: event.id, from: event.from, messageType: event.type },
      });
    } else if (event.kind === "status" && event.status === "failed") {
      const why = event.error?.message || event.error?.title || "delivery failed";
      await recordActivity(sql, {
        type: "whatsapp",
        detail: `WhatsApp delivery failed · ${event.id || event.recipient} · ${why}`.slice(0, 300),
        path: "/api/whatsapp/webhook",
        meta: { messageId: event.id, recipient: event.recipient, error: event.error },
      });
    }
  } catch {
    /* recordActivity already swallows write errors; this guards the
       connection setup so the webhook still answers 200 below. */
  }
}

export default async (req) => {
  const method = String(req.method || "GET").toUpperCase();
  const config = getWhatsAppConfig();

  if (method === "GET") {
    /* Meta's subscription check. */
    if (!config.verifyToken) {
      console.error("whatsapp webhook: WHATSAPP_VERIFY_TOKEN is not set in Netlify");
      return textResponse("WhatsApp webhook is not configured on the server yet.", 500);
    }
    const params = new URL(req.url).searchParams;
    const mode = params.get("hub.mode");
    const token = params.get("hub.verify_token");
    const challenge = params.get("hub.challenge");
    if (mode === "subscribe" && token && timingSafeTextEqual(token, config.verifyToken) && challenge) {
      return textResponse(challenge, 200);
    }
    return textResponse("Forbidden", 403);
  }

  if (method !== "POST") {
    return textResponse("Method not allowed.", 405);
  }

  /* Generous ceiling only: Meta addresses us from many IPs and retries, so
     this is a speed bump against a script hammering the endpoint, nothing
     more. The signature check below is the real gate. */
  const limited = rateLimit(req, { name: "whatsapp-webhook", limit: 600, windowMs: 60 * 1000 });
  if (limited) return limited;

  const rawBody = await req.text();
  if (config.appSecret) {
    const signature = req.headers.get("x-hub-signature-256") || "";
    if (!verifyWhatsAppSignature(rawBody, signature, config.appSecret)) {
      return textResponse("Invalid WhatsApp signature.", 401);
    }
  } else {
    console.warn("whatsapp webhook: WHATSAPP_APP_SECRET is not set — POST signature not checked");
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return textResponse("Invalid JSON payload.", 400);
  }

  if (payload.object && payload.object !== "whatsapp_business_account") {
    return textResponse("ignored", 200);
  }

  for (const event of parseWebhookPayload(payload)) {
    if (event.kind === "status" && event.status === "failed") {
      console.warn("whatsapp delivery failed:", event.id, event.error?.code || "", event.error?.message || "");
    } else if (event.kind === "status" && event.status) {
      console.log("whatsapp status:", event.id, event.status);
    }
    await logEvent(event);
  }

  /* 200, always, once the event is accepted: a non-2xx makes Meta retry the
     same payload for up to a day. */
  return new Response(JSON.stringify({ ok: true, received: true }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
};
