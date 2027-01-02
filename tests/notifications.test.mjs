import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PHONE_COUNTRIES,
  normalizeGovId,
  normalizePhone,
  parsePhoneNumber,
  validateGovId,
} from "../shared/validation.mjs";
import { bookingText } from "../netlify/functions/_lib/messages.mjs";
import {
  notifyBookingEvent,
  resolveGuestRoute,
  runStayMessages,
  sendEmailMessage,
  sendOtpMessage,
  stayMessageKindForDate,
  stayMessageText,
} from "../netlify/functions/_lib/notifications.mjs";
import {
  OTP_MAX_ATTEMPTS,
  hashOtpCode,
  maskDestination,
  requestOtpCode,
  verifyOtpCode,
} from "../netlify/functions/otp.mjs";

/* ---------- phones: trunk zeros, dial codes, every country ---------- */

test("Nigerian trunk zero: 08103346220 becomes +2348103346220", () => {
  const parsed = parsePhoneNumber("08103346220");
  assert.equal(parsed.valid, true);
  assert.equal(parsed.e164, "+2348103346220");
  assert.equal(parsed.country[1], "NG");
});

test("the same number typed three ways lands on one E.164", () => {
  for (const shape of ["0810 034 6220", "+234 810 034 6220", "2348100346220", "8100346220"]) {
    assert.equal(parsePhoneNumber(shape).e164, "+2348100346220", shape);
    assert.equal(normalizePhone(shape), "+2348100346220", shape);
  }
});

test("selected country strips its trunk zero (Ghana, UK)", () => {
  assert.equal(parsePhoneNumber("024 123 4567", { iso: "GH" }).e164, "+233241234567");
  assert.equal(parsePhoneNumber("07123 456789", { iso: "GB" }).e164, "+447123456789");
});

test("Italy keeps its leading zero — it is part of the number", () => {
  assert.equal(parsePhoneNumber("+39 06 1234 5678").e164, "+390612345678");
});

test("full international numbers parse without a selector", () => {
  assert.equal(parsePhoneNumber("+44 7123 456789").e164, "+447123456789");
  assert.equal(parsePhoneNumber("0044 7123 456789").e164, "+447123456789");
  assert.equal(parsePhoneNumber("+1 202 555 0123").e164, "+12025550123");
});

test("bad lengths and unknown country codes are rejected with a hint", () => {
  const short = parsePhoneNumber("0810 034 622", { iso: "NG" });
  assert.equal(short.valid, false);
  assert.match(short.error, /Nigeria/);
  assert.equal(parsePhoneNumber("+999123456").valid, false);
  assert.equal(parsePhoneNumber("").valid, false);
});

test("the selector covers every country with a dial code", () => {
  assert.ok(PHONE_COUNTRIES.length >= 190);
  for (const [name, iso, dial] of PHONE_COUNTRIES) {
    assert.ok(name && /^[A-Z]{2}$/.test(iso) && /^\d+$/.test(dial), `${name}/${iso}/${dial}`);
  }
  assert.ok(PHONE_COUNTRIES.some(c => c[1] === "NG" && c[2] === "234"));
});

/* ---------- government ID formats ---------- */

test("NIN: exactly eleven digits, nothing else", () => {
  assert.equal(validateGovId("nin", "12345678901").valid, true);
  assert.equal(validateGovId("nin", "1234 567 8901").normalized, "12345678901");
  assert.equal(validateGovId("nin", "1234567890").valid, false);
  assert.equal(validateGovId("nin", "1234567890A").valid, false);
  assert.match(validateGovId("nin", "123").error, /11 digits/);
});

test("voter's card VIN: 19 characters, or the last-10 short form", () => {
  assert.equal(validateGovId("voters_card", "90F5AF9CD8295785273").valid, true);
  assert.equal(validateGovId("voters_card", "90F5-AF9C-D829-5785-273").valid, true);
  assert.equal(validateGovId("voters_card", "D8295785273".slice(-10)).valid, true);
  assert.equal(validateGovId("voters_card", "90F5AF9CD82957852").valid, false);
});

test("passport: letter + digits shapes accepted, letters-only rejected", () => {
  assert.equal(validateGovId("passport", "A01234567").valid, true);
  assert.equal(validateGovId("passport", "a01234567").normalized, "A01234567");
  assert.equal(validateGovId("passport", "ABCDEFGHI").valid, false);
  assert.equal(validateGovId("passport", "123456789").valid, false);
  assert.equal(validateGovId("passport", "A01").valid, false);
});

test("unknown ID type and empty values fail with guidance", () => {
  assert.equal(validateGovId("drivers_licence", "X123").valid, false);
  assert.equal(validateGovId("nin", "").valid, false);
  assert.equal(normalizeGovId("passport", " a01-234 5678 "), "A012345678");
});

/* ---------- OTP core ---------- */

function fakeOtpStore() {
  const rows = [];
  const verified = [];
  return {
    rows,
    verified,
    async invalidatePrevious(userId, channel, destination) {
      for (const r of rows) if (r.user_id === userId && r.channel === channel && r.destination === destination) r.consumed_at = new Date();
    },
    async insert(row) {
      rows.push({ id: row.id, user_id: row.userId, channel: row.channel, destination: row.destination, code_hash: row.codeHash, attempts: 0, expires_at: row.expiresAt, consumed_at: null });
    },
    async latest(userId, channel, destination) {
      return rows.filter(r => r.user_id === userId && r.channel === channel && r.destination === destination && !r.consumed_at).at(-1) || null;
    },
    async recordAttempt(id, attempts) {
      const row = rows.find(r => r.id === id);
      row.attempts = attempts;
      if (attempts >= OTP_MAX_ATTEMPTS) row.consumed_at = new Date();
    },
    async consume(id) { rows.find(r => r.id === id).consumed_at = new Date(); },
    async markVerified(userId, channel) { verified.push({ userId, channel }); },
  };
}

const waProfile = {
  user_id: "user-1", email: "guest@example.com", full_name: "Adaeze Obi",
  phone: "+2348103346220", notification_preference: "whatsapp",
  phone_verified_at: null, email_verified_at: null, role: "guest",
};

test("OTP request stores only a hash and sends the code to WhatsApp", async () => {
  const store = fakeOtpStore();
  let sent = null;
  const res = await requestOtpCode({
    profile: waProfile, channel: "whatsapp", store, code: "654321",
    sendImpl: async (msg) => { sent = msg; return { ok: true, channel: "whatsapp" }; },
  });
  assert.equal(res.ok, true);
  assert.equal(sent.code, "654321");
  assert.equal(sent.destination, "+2348103346220");
  assert.equal(store.rows.length, 1);
  assert.notEqual(store.rows[0].code_hash, "654321");
  assert.match(store.rows[0].code_hash, /^[0-9a-f]{64}$/);
  assert.equal(res.destinationMasked, "+•••6220");
});

test("OTP verify: correct code verifies once, wrong codes burn attempts", async () => {
  const store = fakeOtpStore();
  await requestOtpCode({
    profile: waProfile, channel: "whatsapp", store, code: "111222",
    sendImpl: async () => ({ ok: true }),
  });
  const wrong = await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "000000", store });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.attemptsLeft, OTP_MAX_ATTEMPTS - 1);

  const right = await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "111222", store });
  assert.equal(right.ok, true);
  assert.equal(right.user.phoneVerified, true);
  assert.deepEqual(store.verified, [{ userId: "user-1", channel: "whatsapp" }]);

  /* Consumed: the same code cannot be replayed. */
  const replay = await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "111222", store });
  assert.equal(replay.ok, false);
});

test("OTP: expiry and attempt lockout", async () => {
  const store = fakeOtpStore();
  const now = new Date("2026-12-29T10:00:00Z");
  await requestOtpCode({
    profile: waProfile, channel: "whatsapp", store, code: "222333", now,
    sendImpl: async () => ({ ok: true }),
  });
  const later = new Date(now.getTime() + 11 * 60 * 1000);
  const expired = await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "222333", store, now: later });
  assert.equal(expired.ok, false);
  assert.match(expired.error, /expired/);

  const store2 = fakeOtpStore();
  await requestOtpCode({
    profile: waProfile, channel: "whatsapp", store: store2, code: "222333",
    sendImpl: async () => ({ ok: true }),
  });
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
    await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "999999", store: store2 });
  }
  const locked = await verifyOtpCode({ profile: waProfile, channel: "whatsapp", code: "222333", store: store2 });
  assert.equal(locked.ok, false);
});

test("OTP request is a honest 503 while the channel is not configured", async () => {
  const store = fakeOtpStore();
  const res = await requestOtpCode({
    profile: waProfile, channel: "whatsapp", store, code: "333444",
    sendImpl: async () => ({ ok: false, skipped: true, reason: "whatsapp_not_configured" }),
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 503);
});

test("OTP hashes are keyed and destination-bound; masking hides the middle", () => {
  assert.notEqual(hashOtpCode("123456", "+2348103346220", "whatsapp"), hashOtpCode("123457", "+2348103346220", "whatsapp"));
  assert.notEqual(hashOtpCode("123456", "+2348103346220", "whatsapp"), hashOtpCode("123456", "guest@example.com", "email"));
  assert.equal(maskDestination("email", "guest@example.com"), "g***@example.com");
});

test("WhatsApp OTP goes out through Sendchamp's template endpoint", async () => {
  let captured = null;
  const res = await sendOtpMessage(
    { channel: "whatsapp", destination: "0810 334 6220", name: "Adaeze Obi", code: "482913", expiresMinutes: 5 },
    {
      config: {
        apiKey: "SC-test-key",
        baseUrl: "https://api.sendchamp.com/api/v1",
        whatsappSender: "2348100072678",
        templates: { otp: "9b2f-tpl-uuid" },
      },
      fetchImpl: async (url, init) => {
        captured = { url, headers: init.headers, body: JSON.parse(init.body) };
        return {
          ok: true,
          status: 200,
          json: async () => ({ code: 200, status: "success", data: { provider_reference: "MN-WHATSAPP-1" } }),
        };
      },
    },
  );

  assert.equal(res.ok, true);
  assert.equal(res.channel, "whatsapp");
  assert.equal(res.id, "MN-WHATSAPP-1");

  /* The trunk zero became a country code, and the key never lands in the body. */
  assert.equal(captured.url, "https://api.sendchamp.com/api/v1/whatsapp/message/send");
  assert.equal(captured.headers.Authorization, "Bearer SC-test-key");
  assert.equal(captured.body.recipient, "2348103346220");
  assert.equal(captured.body.sender, "2348100072678");
  assert.equal(captured.body.type, "template");
  /* The code is the first body parameter of the approved Authentication template. */
  assert.equal(captured.body.template_code, "9b2f-tpl-uuid");
  assert.deepEqual(captured.body.custom_data.Body, { "1": "482913" });
});

test("with no template code the OTP falls back to plain text", async () => {
  let captured = null;
  const res = await sendOtpMessage(
    { channel: "whatsapp", destination: "+2348103346220", code: "482913" },
    {
      config: { apiKey: "k", baseUrl: "https://api.sendchamp.com/api/v1", whatsappSender: "2348100072678", templates: {} },
      fetchImpl: async (url, init) => {
        captured = JSON.parse(init.body);
        return { ok: true, status: 200, json: async () => ({ code: 200, status: "success" }) };
      },
    },
  );
  assert.equal(res.ok, true);
  assert.equal(captured.type, "text");
  assert.match(captured.message, /482913/);
});

test("SMS is a real channel, and the code travels in the message", async () => {
  let captured = null;
  const res = await sendOtpMessage(
    { channel: "sms", destination: "+2348103346220", code: "555111", expiresMinutes: 10 },
    {
      config: { apiKey: "k", baseUrl: "https://api.sendchamp.com/api/v1", smsSender: "Mosphat", smsRoute: "dnd" },
      fetchImpl: async (url, init) => {
        captured = { url, body: JSON.parse(init.body) };
        return { ok: true, status: 200, json: async () => ({ code: 200, status: "success", data: { id: "MN-SMS-1" } }) };
      },
    },
  );
  assert.equal(res.ok, true);
  assert.equal(captured.url, "https://api.sendchamp.com/api/v1/sms/send");
  assert.deepEqual(captured.body.to, ["2348103346220"]);
  assert.equal(captured.body.sender_name, "Mosphat");
  assert.equal(captured.body.route, "dnd");
  assert.match(captured.body.message, /555111/);
});

/* ---------- Brevo email ---------- */

test("email is a quiet no-op until Brevo is configured", async () => {
  const res = await sendEmailMessage(
    { to: "guest@example.com", subject: "Hi", text: "Hello" },
    { config: { apiKey: "", senderEmail: "mosphat@gmail.com", senderName: "Mosphat" } },
  );
  assert.equal(res.ok, false);
  assert.equal(res.skipped, true);
  assert.equal(res.reason, "brevo_not_configured");
});

test("Brevo send posts the right shape to the SMTP endpoint", async () => {
  let captured = null;
  const res = await sendEmailMessage(
    { to: "guest@example.com", subject: "Payment confirmed", text: "Hello Adaeze" },
    {
      config: { apiKey: "testkey", senderEmail: "mosphat@gmail.com", senderName: "Mosphat Luxury Apartment" },
      fetchImpl: async (url, init) => {
        captured = { url, init };
        return { ok: true, status: 201, json: async () => ({ messageId: "msg-1" }) };
      },
    },
  );
  assert.equal(res.ok, true);
  assert.equal(captured.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(captured.init.headers["api-key"], "testkey");
  const body = JSON.parse(captured.init.body);
  assert.deepEqual(body.to, [{ email: "guest@example.com" }]);
  assert.equal(body.sender.email, "mosphat@gmail.com");
  assert.equal(body.subject, "Payment confirmed");
});

test("Brevo failure returns an error result, never throws", async () => {
  const res = await sendEmailMessage(
    { to: "guest@example.com", subject: "Hi", text: "Hello" },
    {
      config: { apiKey: "badkey", senderEmail: "mosphat@gmail.com", senderName: "Mosphat" },
      fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({ message: "unauthorized" }) }),
    },
  );
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
});

/* ---------- routing by preference ---------- */

test("route follows the saved preference; WhatsApp stays the default", async () => {
  const booking = { guest_email: "guest@example.com", guest_phone: "+2348103346220", user_id: "user-1" };
  const emailRoute = await resolveGuestRoute(booking, {
    lookupProfile: async () => ({ notification_preference: "email", email: "guest@example.com", phone: "+2348103346220" }),
  });
  assert.equal(emailRoute.channel, "email");

  const waRoute = await resolveGuestRoute(booking, {
    lookupProfile: async () => ({ notification_preference: "whatsapp", email: "guest@example.com", phone: "+2348103346220" }),
  });
  assert.equal(waRoute.channel, "whatsapp");

  const fallback = await resolveGuestRoute(booking, { sql: null });
  assert.equal(fallback.channel, "whatsapp");
});

test("email-preference guests get the email copy, with owner alert attempted", async () => {
  let emailed = null;
  const res = await notifyBookingEvent("payment_confirmed", {
    reference: "MOS-TEST1", guest_name: "Adaeze", guest_phone: "+2348103346220",
    check_in: "2027-01-02", check_out: "2027-01-05", total_amount: 150000,
  }, {
    route: { channel: "email", email: "guest@example.com", phone: "+2348103346220" },
    lookupAdminPhone: async () => "",
    config: { apiKey: "testkey", senderEmail: "mosphat@gmail.com", senderName: "Mosphat" },
    fetchImpl: async (url, init) => {
      emailed = JSON.parse(init.body);
      return { ok: true, status: 201, json: async () => ({ messageId: "m1" }) };
    },
  });
  assert.equal(res.ok, true);
  assert.equal(res.channel, "email");
  assert.match(emailed.subject, /Payment confirmed/);
  assert.match(emalledText(emailed), /2:00 PM/);
  assert.match(emalledText(emailed), /12:00 PM/);
  function emalledText(body) { return body.textContent || ""; }
});

test("times are stated plainly in every booking message", () => {
  const booking = { guest_name: "Adaeze", reference: "MOS-T1", check_in: "2027-01-02", check_out: "2027-01-05", total_amount: 150000 };
  for (const kind of ["booking_created", "payment_confirmed", "booking_cancelled", "check_in", "stay", "check_out"]) {
    const text = bookingText(kind, booking);
    assert.match(text, /2:00 PM/, kind);
    assert.match(text, /12:00 PM/, kind);
  }
});

/* ---------- stay lifecycle ---------- */

test("stay kind by date: check-in day, middle days, check-out day", () => {
  const booking = { status: "confirmed", check_in: "2027-01-02", check_out: "2027-01-05" };
  assert.equal(stayMessageKindForDate(booking, "2027-01-01"), null);
  assert.equal(stayMessageKindForDate(booking, "2027-01-02"), "check_in");
  assert.equal(stayMessageKindForDate(booking, "2027-01-03"), "stay");
  assert.equal(stayMessageKindForDate(booking, "2027-01-04"), "stay");
  assert.equal(stayMessageKindForDate(booking, "2027-01-05"), "check_out");
  assert.equal(stayMessageKindForDate(booking, "2027-01-06"), null);
  assert.equal(stayMessageKindForDate({ ...booking, status: "cancelled" }, "2027-01-03"), null);
});

test("stay message carries the admin WhatsApp link when set", () => {
  const text = stayMessageText(
    { guest_name: "Adaeze", reference: "MOS-T1", check_in: "2027-01-02", check_out: "2027-01-05" },
    "stay",
    { ownerPhone: "+234 810 007 2678" },
  );
  assert.match(text, /wa\.me\/2348100072678/);
});

test("daily run: one message per booking per day, claim prevents doubles", async () => {
  const booking = { reference: "MOS-RUN1", status: "confirmed", check_in: "2027-01-02", check_out: "2027-01-05", guest_phone: "+2348103346220", guest_email: "guest@example.com" };
  const claimed = new Set();
  const sends = [];
  const opts = {
    today: "2027-01-03",
    listDueBookings: async () => [booking],
    claimStayMessage: async (b, kind) => {
      const key = `${b.reference}:${kind}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    },
    releaseStayMessage: async (b, kind) => { claimed.delete(`${b.reference}:${kind}`); },
    sendStayMessage: async (b, kind) => { sends.push(kind); return { ok: true, channel: "whatsapp" }; },
  };

  const first = await runStayMessages(opts);
  assert.deepEqual(first.sent, [{ reference: "MOS-RUN1", kind: "stay" }]);

  const second = await runStayMessages(opts);
  assert.deepEqual(second.sent, []);
  assert.deepEqual(second.alreadySent, ["MOS-RUN1"]);
  assert.equal(sends.length, 1);
});

test("daily run: a failed send releases the claim for tomorrow's retry", async () => {
  const booking = { reference: "MOS-RUN2", status: "confirmed", check_in: "2027-01-02", check_out: "2027-01-05", guest_phone: "+2348103346220" };
  const claimed = new Set();
  let attempts = 0;
  const summary = await runStayMessages({
    today: "2027-01-02",
    listDueBookings: async () => [booking],
    claimStayMessage: async (b, kind) => {
      const key = `${b.reference}:${kind}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    },
    releaseStayMessage: async (b, kind) => { claimed.delete(`${b.reference}:${kind}`); },
    sendStayMessage: async () => { attempts++; return { ok: false, error: "Meta 500" }; },
  });
  assert.equal(attempts, 1);
  assert.equal(summary.failed.length, 1);
  assert.equal(claimed.size, 0);
});
