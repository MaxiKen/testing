/* WhatsApp Cloud API: the Meta verification handshake, the signed webhook,
   and the booking/payment notifications.

   What must hold:
   1. Meta's GET handshake answers the challenge only on an exact token
      match (and says "not configured", 500, when the server has no token).
   2. Webhook POSTs are only accepted with a valid X-Hub-Signature-256 when
      an app secret is configured; junk in, a clean refusal out.
   3. Notifications use the approved templates with parameters in the
      documented order — and a Meta/network failure can never throw into the
      booking or payment that triggered it.
   4. The paste-ready Callback URL is actually routed in netlify.toml. */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";

import handler from "../netlify/functions/whatsapp-webhook.mjs";
import {
  OTP_TEMPLATE_LANGUAGE,
  normalizeWhatsAppPhone,
  notifyBookingCancelled,
  notifyBookingCreated,
  notifyPaymentConfirmed,
  parseWebhookPayload,
  sendWhatsAppOtpTemplate,
  sendWhatsAppTemplate,
  sendWhatsAppText,
  verifyWhatsAppSignature,
} from "../netlify/functions/_lib/whatsapp.mjs";
import { getWhatsAppConfig } from "../netlify/functions/_lib/env.mjs";
import { fakeRequest } from "./helpers/env.mjs";

const SITE = "https://mosphatluxuryapartment.com";
const CALLBACK = `${SITE}/api/whatsapp/webhook`;
/* The site's own domain — the Callback URL Meta must be given once DNS+TLS
   are live (see docs/custom-domain.md); until then the same path works on
   mosphat.netlify.app. */
const LIVE_CALLBACK = "https://mosphat.com.ng/api/whatsapp/webhook";
const TOKEN = "test-verify-token-123";
const SECRET = "test-app-secret";
const WA_KEYS = [
  "DATABASE_URL", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_ACCESS_TOKEN",
  "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_OWNER_PHONE",
  "WHATSAPP_TEMPLATE_BOOKING_CREATED", "WHATSAPP_TEMPLATE_PAYMENT_CONFIRMED",
  "WHATSAPP_TEMPLATE_BOOKING_CANCELLED", "WHATSAPP_TEMPLATE_LANGUAGE",
];

/* Run `fn` with a clean, known WhatsApp environment, then put the real one back. */
async function withEnv(values, fn) {
  const saved = new Map(WA_KEYS.map(key => [key, process.env[key]]));
  for (const key of WA_KEYS) delete process.env[key];
  for (const [key, value] of Object.entries(values)) {
    if (value) process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const key of WA_KEYS) {
      const original = saved.get(key);
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    }
  }
}

const sign = (rawBody, secret = SECRET) =>
  "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

function postRequest(rawBody, signature) {
  return new Request(CALLBACK, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(signature ? { "x-hub-signature-256": signature } : {}),
    },
    body: rawBody,
  });
}

const BOOKING = {
  reference: "MSP-AB12CD34",
  guest_name: "Ada Obi",
  guest_phone: "0810 007 2678",
  check_in: "2026-02-10",
  check_out: "2026-02-12",
  total_amount: 150000,
};

const CONFIGURED = {
  verifyToken: TOKEN,
  appSecret: SECRET,
  accessToken: "test-access-token",
  phoneNumberId: "1234567890",
  businessAccountId: "",
  apiVersion: "v23.0",
  ownerPhone: "",
  templateLanguage: "en_US",
  templates: {
    bookingCreated: "booking_created",
    paymentConfirmed: "payment_confirmed",
    bookingCancelled: "booking_cancelled",
  },
  webhookConfigured: true,
  messagingConfigured: true,
};

function fetchStub(result = { ok: true, status: 200, body: { messages: [{ id: "wamid.1", message_status: "accepted" }] } }) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    if (result instanceof Error) throw result;
    return {
      ok: result.ok,
      status: result.status,
      json: async () => result.body,
    };
  };
  return { calls, fetchImpl };
}

/* ---------- config & small helpers ---------- */

test("getWhatsAppConfig defaults the template names and reports what is configured", () => {
  const bare = getWhatsAppConfig({});
  assert.equal(bare.webhookConfigured, false);
  assert.equal(bare.messagingConfigured, false);
  assert.equal(bare.templates.bookingCreated, "booking_created");
  assert.equal(bare.templates.paymentConfirmed, "payment_confirmed");
  assert.equal(bare.templates.bookingCancelled, "booking_cancelled");
  assert.equal(bare.templates.otp, "otp");
  assert.equal(bare.templateLanguage, "en_US");

  const ready = getWhatsAppConfig({
    WHATSAPP_VERIFY_TOKEN: TOKEN,
    WHATSAPP_ACCESS_TOKEN: "tok",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_TEMPLATE_BOOKING_CREATED: "my_booking_tpl",
  });
  assert.equal(ready.webhookConfigured, true);
  assert.equal(ready.messagingConfigured, true);
  assert.equal(ready.templates.bookingCreated, "my_booking_tpl");
});

test("normalizeWhatsAppPhone gives Meta the digits-only international form", () => {
  assert.equal(normalizeWhatsAppPhone("0810 007 2678"), "2348100072678");
  assert.equal(normalizeWhatsAppPhone("+234 810 007 2678"), "2348100072678");
  assert.equal(normalizeWhatsAppPhone("2348100072678"), "2348100072678");
  assert.equal(normalizeWhatsAppPhone("8100072678"), "2348100072678");
  assert.equal(normalizeWhatsAppPhone("123"), "");
  assert.equal(normalizeWhatsAppPhone(""), "");
  assert.equal(normalizeWhatsAppPhone(null), "");
});

test("verifyWhatsAppSignature accepts only the exact HMAC of the raw body", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account" });
  assert.equal(verifyWhatsAppSignature(body, sign(body), SECRET), true);
  assert.equal(verifyWhatsAppSignature(body, sign(body, "wrong-secret"), SECRET), false);
  assert.equal(verifyWhatsAppSignature(body + " ", sign(body), SECRET), false, "re-serialised/tampered bodies must fail");
  assert.equal(verifyWhatsAppSignature(body, "", SECRET), false);
  assert.equal(verifyWhatsAppSignature(body, sign(body), ""), false);
  assert.equal(verifyWhatsAppSignature(body, "sha256=not-hex", SECRET), false);
});

/* ---------- the GET verification handshake ---------- */

test("the handshake echoes the challenge only for a subscribe with the exact token", async () => {
  await withEnv({ WHATSAPP_VERIFY_TOKEN: TOKEN }, async () => {
    const url = `${CALLBACK}?hub.mode=subscribe&hub.verify_token=${TOKEN}&hub.challenge=1158201444`;
    const res = await handler(fakeRequest(url));
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "1158201444");
  });
});

test("the handshake refuses a wrong token, a wrong mode, and a missing challenge", async () => {
  await withEnv({ WHATSAPP_VERIFY_TOKEN: TOKEN }, async () => {
    const wrongToken = await handler(fakeRequest(`${CALLBACK}?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=x`));
    assert.equal(wrongToken.status, 403);
    const wrongMode = await handler(fakeRequest(`${CALLBACK}?hub.mode=unsubscribe&hub.verify_token=${TOKEN}&hub.challenge=x`));
    assert.equal(wrongMode.status, 403);
    const noChallenge = await handler(fakeRequest(`${CALLBACK}?hub.mode=subscribe&hub.verify_token=${TOKEN}`));
    assert.equal(noChallenge.status, 403);
  });
});

test("the handshake says not-configured (500) when Netlify has no verify token", async () => {
  await withEnv({}, async () => {
    const res = await handler(fakeRequest(`${CALLBACK}?hub.mode=subscribe&hub.verify_token=${TOKEN}&hub.challenge=x`));
    assert.equal(res.status, 500);
  });
});

/* ---------- webhook POSTs ---------- */

const MESSAGE_PAYLOAD = {
  object: "whatsapp_business_account",
  entry: [{
    id: "WABA1",
    changes: [{
      field: "messages",
      value: {
        messaging_product: "whatsapp",
        metadata: { phone_number_id: "1234567890" },
        contacts: [{ wa_id: "2348100072678", profile: { name: "Ada Obi" } }],
        messages: [{
          from: "2348100072678",
          id: "wamid.reply1",
          timestamp: "1767000000",
          type: "text",
          text: { body: "Hello, is parking available?" },
        }],
        statuses: [{
          id: "wamid.1",
          recipient_id: "2348100072678",
          status: "failed",
          timestamp: "1767000001",
          errors: [{ code: 131030, title: "Recipient not in allowed list", message: "…outside the allowed list." }],
        }],
      },
    }],
  }],
};

test("parseWebhookPayload flattens messages and statuses, with sender names", () => {
  const events = parseWebhookPayload(MESSAGE_PAYLOAD);
  assert.equal(events.length, 2);
  assert.deepEqual(events[0], {
    kind: "message",
    id: "wamid.reply1",
    from: "2348100072678",
    type: "text",
    text: "Hello, is parking available?",
    timestamp: "1767000000",
    profileName: "Ada Obi",
  });
  assert.equal(events[1].kind, "status");
  assert.equal(events[1].status, "failed");
  assert.equal(events[1].error.code, 131030);
  assert.deepEqual(parseWebhookPayload(null), []);
  assert.deepEqual(parseWebhookPayload({}), []);
});

test("a correctly signed POST is accepted with 200 { ok: true }", async () => {
  await withEnv({ WHATSAPP_APP_SECRET: SECRET }, async () => {
    const raw = JSON.stringify(MESSAGE_PAYLOAD);
    const res = await handler(postRequest(raw, sign(raw)));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, received: true });
  });
});

test("delivered status receipts are logged with their wamid for delivery tracking", async () => {
  await withEnv({ WHATSAPP_APP_SECRET: SECRET }, async () => {
    const payload = structuredClone(MESSAGE_PAYLOAD);
    payload.entry[0].changes[0].value.messages = [];
    payload.entry[0].changes[0].value.statuses = [{
      id: "wamid.1",
      recipient_id: "2348100072678",
      status: "delivered",
      timestamp: "1767000002",
    }];
    const raw = JSON.stringify(payload);
    const originalLog = console.log;
    const lines = [];
    console.log = (...args) => lines.push(args.join(" "));
    try {
      const res = await handler(postRequest(raw, sign(raw)));
      assert.equal(res.status, 200);
    } finally {
      console.log = originalLog;
    }
    assert.match(lines.join("\n"), /whatsapp status: wamid\.1 delivered/);
  });
});

test("a POST with a bad or missing signature is refused when an app secret is set", async () => {
  await withEnv({ WHATSAPP_APP_SECRET: SECRET }, async () => {
    const raw = JSON.stringify(MESSAGE_PAYLOAD);
    assert.equal((await handler(postRequest(raw, sign(raw, "attacker-secret")))).status, 401);
    assert.equal((await handler(postRequest(raw, ""))).status, 401);
    assert.equal((await handler(postRequest(raw + " ", sign(raw)))).status, 401);
  });
});

test("invalid JSON is a 400 and other Meta objects are acknowledged and ignored", async () => {
  await withEnv({ WHATSAPP_APP_SECRET: SECRET }, async () => {
    const garbage = "{not json";
    assert.equal((await handler(postRequest(garbage, sign(garbage)))).status, 400);

    const other = JSON.stringify({ object: "instagram", entry: [] });
    const res = await handler(postRequest(other, sign(other)));
    assert.equal(res.status, 200);
  });
});

test("without an app secret the POST is accepted (gradual setup), but junk still refuses cleanly", async () => {
  await withEnv({}, async () => {
    const raw = JSON.stringify(MESSAGE_PAYLOAD);
    assert.equal((await handler(postRequest(raw, ""))).status, 200);
    assert.equal((await handler(fakeRequest(CALLBACK, { method: "PUT" }))).status, 405);
  });
});

/* ---------- sending ---------- */

test("sendWhatsAppTemplate posts the template shape to the Graph messages endpoint", async () => {
  const { calls, fetchImpl } = fetchStub();
  const res = await sendWhatsAppTemplate("0810 007 2678", "booking_created", ["Ada Obi", "MSP-AB12CD34"], { config: CONFIGURED, fetchImpl });
  assert.equal(res.ok, true);
  assert.equal(res.id, "wamid.1");
  assert.equal(res.messageStatus, "accepted");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://graph.facebook.com/v23.0/1234567890/messages");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-access-token");
  assert.deepEqual(calls[0].body, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: "2348100072678",
    type: "template",
    template: {
      name: "booking_created",
      language: { code: "en_US" },
      components: [{
        type: "body",
        parameters: [
          { type: "text", text: "Ada Obi" },
          { type: "text", text: "MSP-AB12CD34" },
        ],
      }],
    },
  });
});

test("sendWhatsAppOtpTemplate posts Meta's Authentication copy-code shape (code in body and button)", async () => {
  const { calls, fetchImpl } = fetchStub();
  const res = await sendWhatsAppOtpTemplate("0810 007 2678", "482913", {
    config: CONFIGURED, fetchImpl, templateName: "otp",
  });
  assert.equal(res.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.type, "template");
  assert.equal(calls[0].body.template.name, "otp");
  assert.deepEqual(calls[0].body.template.components, [
    {
      type: "body",
      parameters: [{ type: "text", text: "482913" }],
    },
    {
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: "482913" }],
    },
  ]);

  const quiet = fetchStub();
  assert.equal(
    (await sendWhatsAppOtpTemplate("08100072678", "  ", { config: CONFIGURED, fetchImpl: quiet.fetchImpl, templateName: "otp" })).reason,
    "empty_code",
  );
  assert.equal(quiet.calls.length, 0);
});

test("the OTP template is always sent as en_US, whatever the booking template language is", async () => {
  /* WHATSAPP_TEMPLATE_LANGUAGE belongs to the booking templates. Setting it to
     "en" or "English" must not change the OTP, which Meta approved as English (US). */
  for (const shared of ["en", "English", "en_GB"]) {
    const { calls, fetchImpl } = fetchStub();
    const res = await sendWhatsAppOtpTemplate("0810 007 2678", "482913", {
      config: { ...CONFIGURED, templateLanguage: shared }, fetchImpl, templateName: "otp",
    });
    assert.equal(res.ok, true, shared);
    assert.equal(calls[0].body.template.language.code, "en_US", shared);
  }
  assert.equal(OTP_TEMPLATE_LANGUAGE, "en_US");

  /* Booking templates still follow WHATSAPP_TEMPLATE_LANGUAGE. */
  const booking = fetchStub();
  await sendWhatsAppTemplate("0810 007 2678", "booking_created", ["Ada"], {
    config: { ...CONFIGURED, templateLanguage: "en_GB" }, fetchImpl: booking.fetchImpl,
  });
  assert.equal(booking.calls[0].body.template.language.code, "en_GB");
});

test("sendWhatsAppText posts a plain text message and refuses empty/invalid input without calling Meta", async () => {
  const { calls, fetchImpl } = fetchStub();
  const res = await sendWhatsAppText("+2348100072678", "Hello Ada", { config: CONFIGURED, fetchImpl });
  assert.equal(res.ok, true);
  assert.equal(calls[0].body.type, "text");
  assert.equal(calls[0].body.text.body, "Hello Ada");

  const quiet = fetchStub();
  assert.equal((await sendWhatsAppText("123", "hi", { config: CONFIGURED, fetchImpl: quiet.fetchImpl })).reason, "invalid_phone");
  assert.equal((await sendWhatsAppText("08100072678", "  ", { config: CONFIGURED, fetchImpl: quiet.fetchImpl })).reason, "empty_message");
  assert.equal(quiet.calls.length, 0);
});

test("notifyBookingCreated sends the booking_created template with parameters in order", async () => {
  await withEnv({
    WHATSAPP_ACCESS_TOKEN: "test-access-token",
    WHATSAPP_PHONE_NUMBER_ID: "1234567890",
  }, async () => {
    const { calls, fetchImpl } = fetchStub();
    const res = await notifyBookingCreated(BOOKING, { fetchImpl });
    assert.equal(res.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].body.to, "2348100072678");
    assert.equal(calls[0].body.template.name, "booking_created");
    assert.deepEqual(
      calls[0].body.template.components[0].parameters.map(p => p.text),
      ["Ada Obi", "MSP-AB12CD34", "2026-02-10", "2026-02-12", "NGN 150,000"],
    );
  });
});

test("notifyPaymentConfirmed quotes the verified paid amount, not the booking row", async () => {
  const { calls, fetchImpl } = fetchStub();
  const res = await notifyPaymentConfirmed(BOOKING, { config: CONFIGURED, fetchImpl, amount: 149500, currency: "NGN" });
  assert.equal(res.ok, true);
  assert.equal(calls[0].body.template.name, "payment_confirmed");
  assert.equal(calls[0].body.template.components[0].parameters[4].text, "NGN 149,500");
});

test("with no template configured the notification falls back to plain text", async () => {
  const { calls, fetchImpl } = fetchStub();
  const res = await notifyBookingCancelled(BOOKING, { config: CONFIGURED, fetchImpl, templateName: "" });
  assert.equal(res.ok, true);
  assert.equal(calls[0].body.type, "text");
  assert.match(calls[0].body.text.body, /booking MSP-AB12CD34 has been cancelled/);
});

test("the owner alert goes to WHATSAPP_OWNER_PHONE as a separate text, when set", async () => {
  const { calls, fetchImpl } = fetchStub();
  const config = { ...CONFIGURED, ownerPhone: "+234 900 000 0000" };
  const res = await notifyBookingCreated(BOOKING, { config, fetchImpl });
  assert.equal(res.ok, true);
  assert.equal(calls.length, 2, "guest template + owner text");
  assert.equal(calls[1].body.to, "2349000000000");
  assert.equal(calls[1].body.type, "text");
  assert.match(calls[1].body.text.body, /MSP-AB12CD34/);
  assert.equal(res.owner.ok, true);
});

test("notifications are quiet no-ops when WhatsApp is not configured or the guest has no phone", async () => {
  const { calls, fetchImpl } = fetchStub();
  const bare = { ...CONFIGURED, accessToken: "", phoneNumberId: "" };
  const unconfigured = await notifyBookingCreated(BOOKING, { config: bare, fetchImpl });
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.reason, "whatsapp_not_configured");

  const noPhone = await notifyBookingCreated({ ...BOOKING, guest_phone: "" }, { config: CONFIGURED, fetchImpl });
  assert.equal(noPhone.reason, "no_guest_phone");
  assert.equal(calls.length, 0, "Meta must not be called in either case");
});

test("a Meta outage or rejection never throws into the booking/payment flow", async () => {
  const down = fetchStub(new Error("fetch failed"));
  const res1 = await notifyBookingCreated(BOOKING, { config: CONFIGURED, fetchImpl: down.fetchImpl });
  assert.equal(res1.ok, false);
  assert.match(res1.error, /fetch failed/);

  const rejected = fetchStub({ ok: false, status: 400, body: { error: { code: 132000, message: "Template not found" } } });
  const res2 = await notifyPaymentConfirmed(BOOKING, { config: CONFIGURED, fetchImpl: rejected.fetchImpl });
  assert.equal(res2.ok, false);
  assert.equal(res2.code, 132000);
  assert.match(res2.error, /Template not found/);
});

/* ---------- wiring: the values to paste, and the hooks that send ---------- */

test("the Callback URL is routed to the webhook function and documented with its token", () => {
  const toml = readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
  assert.match(toml, /from = "\/api\/whatsapp\/webhook"/);
  assert.match(toml, /to = "\/\.netlify\/functions\/whatsapp-webhook"/);
  /* The specific rule must come before the generic /api/* catch-all. */
  assert.ok(toml.indexOf("/api/whatsapp/webhook") < toml.indexOf('from = "/api/*"'));

  const doc = readFileSync(new URL("../docs/whatsapp.md", import.meta.url), "utf8");
  assert.ok(doc.includes(LIVE_CALLBACK), "docs/whatsapp.md must carry the exact live Callback URL");
  assert.ok(doc.includes("WHATSAPP_VERIFY_TOKEN"), "docs must say where the token is set on the server");
  /* The raw token must never be committed: Netlify publishes the repo root
     and its secret scanner blocks deploys that contain the env value. */
  assert.ok(doc.includes("PASTE_YOUR_VERIFY_TOKEN_HERE"), "docs must use a placeholder for the Verify token");
  assert.ok(!/mosphat-wa-[0-9a-f]{48}/.test(doc), "docs must not contain a raw verify token");

  const envExample = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  for (const name of ["WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) {
    assert.ok(envExample.includes(`${name}=`), `.env.example must list ${name}`);
  }
});

test("booking and payment flows actually call the notifiers", () => {
  const read = rel => readFileSync(new URL(rel, import.meta.url), "utf8");
  const bookings = read("../netlify/functions/bookings.mjs");
  assert.ok(bookings.includes("notifyBookingCreated(rows[0])"), "booking creation notifies");
  assert.ok(bookings.includes("notifyBookingCancelled(cancelled[0])"), "guest cancel notifies");
  assert.ok(bookings.includes("notifyBookingCancelled(rows[0])"), "admin cancel notifies");

  for (const rel of ["../netlify/functions/paystack-verify.mjs", "../netlify/functions/paystack-webhook.mjs"]) {
    const source = read(rel);
    assert.ok(source.includes("notifyPaymentConfirmed(bookingBefore"), `${rel} must notify on payment`);
    assert.ok(source.includes('bookingBefore.status !== "confirmed"'), `${rel} must notify only once (unpaid → confirmed)`);
  }
});
