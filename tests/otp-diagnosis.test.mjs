/* Where did a verification code fail? These tests pin the answer for each
   failure the code can meet: our code, our Netlify setup, Neon, WhatsApp, and
   the network. No real Meta, Neon or database is contacted. */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";

import {
  buildTrace,
  classifyNeonSendOtp,
  classifyNeonWebhookReason,
  classifySendResult,
  findUnmatchedNeonSends,
  formatTrace,
  maskPhone,
  maskPhoneFromJsonBody,
  readOtpTraces,
  recordOtpTrace,
  summariseDiagnosis,
} from "../netlify/functions/_lib/otp-diagnosis.mjs";
import { buildDiagnosticsReport, runTestSend } from "../netlify/functions/otp-diagnostics.mjs";
import handlerWebhook from "../netlify/functions/neon-phone-webhook.mjs";
import { fakeRequest } from "./helpers/env.mjs";

const SECRET_TOKEN = "fake-token-not-real";

/* Capture console output for one async run. */
async function captureLogs(run) {
  const lines = [];
  const original = { log: console.log, warn: console.warn, error: console.error };
  console.log = (...args) => lines.push(args.join(" "));
  console.warn = (...args) => lines.push(args.join(" "));
  console.error = (...args) => lines.push(args.join(" "));
  try {
    const value = await run();
    return { value, lines };
  } finally {
    Object.assign(console, original);
  }
}

/* A database stand-in that records statements and returns given rows for reads. */
function sqlSpy({ fail = false, rows = [] } = {}) {
  const calls = [];
  const record = (text, values) => {
    calls.push({ text, values });
    if (fail) throw new Error("database is down");
    return text.includes("FROM activity_log") ? rows : [];
  };
  const sql = async (strings, ...values) => record(strings.join("?"), values);
  sql.query = async (text, params = []) => record(text, params);
  return { sql, calls };
}

/* ---------- WhatsApp send results ---------- */

test("a send Meta accepted is reported as no fault, with its message id", () => {
  const out = classifySendResult({ ok: true, id: "wamid.abc", messageStatus: "accepted" });
  assert.equal(out.ok, true);
  assert.equal(out.origin, "ok");
  assert.equal(out.wamid, "wamid.abc");
});

test("missing WhatsApp configuration is our setup, not WhatsApp", () => {
  const out = classifySendResult({ ok: false, skipped: true, reason: "whatsapp_not_configured" });
  assert.equal(out.origin, "our_config");
  assert.match(out.hint, /WHATSAPP_ACCESS_TOKEN/);
});

test("a Meta error code is WhatsApp, with an explanation when we know the code", () => {
  const out = classifySendResult({ ok: false, status: 400, code: 131030, error: "Recipient phone number not in allowed list" });
  assert.equal(out.origin, "whatsapp");
  assert.equal(out.metaCode, "131030");
  assert.match(out.summary, /Recipient phone number not in allowed list/);
  assert.match(out.hint, /allowed list/);
});

test("a template language mismatch (132001) points at the en_US OTP template", () => {
  const out = classifySendResult({ ok: false, status: 400, code: 132001, error: "template not found" });
  assert.equal(out.origin, "whatsapp");
  assert.match(out.hint, /English \(US\)/);
});

test("an unknown Meta error code still reports Meta's own message", () => {
  const out = classifySendResult({ ok: false, status: 400, code: 999999, error: "Something new" });
  assert.equal(out.origin, "whatsapp");
  assert.match(out.summary, /error 999999: Something new/);
  assert.match(out.hint, /error reference/);
});

test("a Meta HTTP error without a code is WhatsApp; a 5xx says to retry", () => {
  const server = classifySendResult({ ok: false, status: 503, error: "Meta returned HTTP 503" });
  assert.equal(server.origin, "whatsapp");
  assert.match(server.hint, /Retry/);
  const refused = classifySendResult({ ok: false, status: 401, error: "Meta returned HTTP 401" });
  assert.equal(refused.origin, "whatsapp");
  assert.match(refused.hint, /token/);
});

test("timeouts and connection failures are the network, not our code or Meta", () => {
  assert.equal(classifySendResult({ ok: false, error: "WhatsApp request timed out." }).origin, "network");
  assert.equal(classifySendResult({ ok: false, error: "fetch failed" }).origin, "network");
  assert.equal(classifySendResult({ ok: false, error: "getaddrinfo ENOTFOUND graph.facebook.com" }).origin, "network");
});

test("a bad stored phone number is our data, and an unexpected exception is our code", () => {
  assert.equal(classifySendResult({ ok: false, skipped: true, reason: "invalid_phone" }).origin, "our_code");
  const crash = classifySendResult({ ok: false, skipped: false, channel: "whatsapp", error: "Cannot read properties of undefined" });
  assert.equal(crash.origin, "our_code");
  assert.match(crash.summary, /Cannot read properties/);
});

/* ---------- Neon ---------- */

test("Neon accepting the code request is no fault; the webhook is next", () => {
  const out = classifyNeonSendOtp({ status: 200, body: "{}" });
  assert.equal(out.origin, "ok");
  assert.match(out.summary, /webhook/);
});

test("Neon refusing the request is Neon, with a hint for each kind of refusal", () => {
  const missing = classifyNeonSendOtp({ status: 404, body: "" });
  assert.equal(missing.origin, "neon");
  assert.match(missing.hint, /Phone Authentication/);

  const rejected = classifyNeonSendOtp({ status: 400, body: JSON.stringify({ message: "Invalid phone number" }) });
  assert.equal(rejected.origin, "neon");
  assert.match(rejected.summary, /Invalid phone number/);
  assert.match(rejected.hint, /webhook/);

  assert.match(classifyNeonSendOtp({ status: 401, body: "" }).hint, /NEON_AUTH_BASE_URL/);
  assert.match(classifyNeonSendOtp({ status: 429, body: "" }).hint, /rate limit/);
  assert.equal(classifyNeonSendOtp({ status: 502, body: "<html>" }).origin, "neon");
});

test("each reason a webhook request is refused gets the right origin", () => {
  assert.equal(classifyNeonWebhookReason("no_auth_config").origin, "our_config");
  assert.equal(classifyNeonWebhookReason("unknown_kid").origin, "our_config");
  assert.equal(classifyNeonWebhookReason("bad_signature").origin, "our_config");
  assert.equal(classifyNeonWebhookReason("jwks_error").origin, "network");
  assert.equal(classifyNeonWebhookReason("missing_headers").origin, "neon");
  assert.equal(classifyNeonWebhookReason("stale_timestamp").origin, "neon");
  assert.equal(classifyNeonWebhookReason("something_else").origin, "our_code");
});

test("a phone number is shown masked everywhere it is logged or stored", () => {
  assert.equal(maskPhone("+2348103346220"), "+•••6220");
  assert.equal(maskPhone(""), "");
  assert.equal(maskPhoneFromJsonBody(JSON.stringify({ phoneNumber: "+2348103346220" })), "+•••6220");
  assert.equal(maskPhoneFromJsonBody("not json"), "");
});

test("a trace keeps only its known fields, so a code or token cannot ride along", () => {
  const trace = buildTrace({ stage: "otp_endpoint", ok: false, origin: "whatsapp", code: "482913", token: SECRET_TOKEN, hint: "" });
  assert.deepEqual(Object.keys(trace).sort(), ["ok", "origin", "stage"]);
  assert.ok(!formatTrace(trace).includes("482913"));
  assert.ok(!formatTrace(trace).includes(SECRET_TOKEN));
});

/* ---------- writing and reading traces ---------- */

test("a trace is logged as one line and stored as an otp activity row", async () => {
  const spy = sqlSpy();
  const { value, lines } = await captureLogs(() => recordOtpTrace({
    stage: "neon_webhook", ok: false, origin: "whatsapp", phone: "+•••6220",
    summary: "Meta refused the message (error 131030).", metaCode: "131030",
  }, { sql: spy.sql }));
  assert.equal(value, true);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /OTP trace · Neon → WhatsApp delivery · FAILED · origin=whatsapp · phone=\+•••6220/);
  const insert = spy.calls.find(c => c.text.includes("INSERT INTO activity_log"));
  assert.ok(insert.values.includes("otp"));
});

test("without a database the trace is still logged, and nothing throws", async () => {
  const { value, lines } = await captureLogs(() => recordOtpTrace({
    stage: "otp_endpoint", ok: true, origin: "ok", summary: "WhatsApp accepted the message.",
  }, { sql: null }));
  assert.equal(value, false);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /ok · origin=ok/);
});

test("a database that is down never changes the send it describes", async () => {
  const spy = sqlSpy({ fail: true });
  const { value } = await captureLogs(() => recordOtpTrace({
    stage: "otp_endpoint", ok: false, origin: "whatsapp", summary: "x",
  }, { sql: spy.sql }));
  assert.equal(value, false);
});

test("recent traces are read back newest first, with their own timestamps", async () => {
  const rows = [
    { created_at: "2027-01-01T10:05:00Z", meta: { stage: "neon_webhook", ok: true, origin: "ok", at: "2027-01-01T10:05:00.000Z" } },
    { created_at: "2027-01-01T10:00:00Z", meta: { stage: "neon_send_otp", ok: true, origin: "ok", at: "2027-01-01T10:00:00.000Z" } },
  ];
  const spy = sqlSpy({ rows });
  const { traces, error } = await readOtpTraces(spy.sql);
  assert.equal(error, null);
  assert.equal(traces.length, 2);
  assert.equal(traces[0].stage, "neon_webhook");
  assert.equal(traces[1].at, "2027-01-01T10:00:00.000Z");
});

test("an unreadable history is reported as an error string, not thrown", async () => {
  const spy = sqlSpy({ fail: true });
  const { traces, error } = await captureLogs(() => readOtpTraces(spy.sql)).then(r => r.value);
  assert.deepEqual(traces, []);
  assert.match(error, /could not be read/);
});

/* ---------- the verdict ---------- */

const NOW = Date.parse("2027-01-01T12:00:00Z");

test("a Neon send with no matching webhook is flagged as Neon not calling us", () => {
  const traces = [{ stage: "neon_send_otp", ok: true, origin: "ok", phone: "+•••6220", at: "2027-01-01T11:59:00.000Z" }];
  assert.equal(findUnmatchedNeonSends(traces, NOW).length, 1);

  const matched = [
    ...traces,
    { stage: "neon_webhook", ok: true, origin: "ok", phone: "+•••6220", at: "2027-01-01T11:59:01.000Z" },
  ];
  assert.equal(findUnmatchedNeonSends(matched, NOW).length, 0);
});

test("a send older than a day is not counted against Neon", () => {
  const traces = [{ stage: "neon_send_otp", ok: true, origin: "ok", phone: "+•••6220", at: "2026-12-30T11:00:00.000Z" }];
  assert.equal(findUnmatchedNeonSends(traces, NOW).length, 0);
});

test("a failing live check outranks an older failed trace, and names its origin", () => {
  const checks = [
    { id: "meta_otp_template", label: "template", origin: "whatsapp", ok: false, detail: "exists only as en (APPROVED).", hint: "Approve in English (US)." },
  ];
  const verdict = summariseDiagnosis({ checks, traces: [], now: NOW });
  assert.equal(verdict.origin, "whatsapp");
  assert.match(verdict.summary, /exists only as en/);
});

test("a missing configuration is reported before anything else", () => {
  const checks = [
    { id: "config_whatsapp", label: "token", origin: "our_config", ok: false, detail: "Missing in Netlify: WHATSAPP_ACCESS_TOKEN.", hint: "Set it." },
    { id: "meta_phone_number", label: "phone", origin: "whatsapp", ok: false, detail: "Meta said no.", hint: "" },
  ];
  assert.equal(summariseDiagnosis({ checks, traces: [], now: NOW }).origin, "our_config");
});

test("with every check passing and no failure, the verdict says so and suggests a test send", () => {
  const checks = [{ id: "meta_phone_number", origin: "whatsapp", ok: true }];
  const verdict = summariseDiagnosis({ checks, traces: [], now: NOW });
  assert.equal(verdict.origin, "ok");
  assert.match(verdict.summary, /test code/);
});

test("a newer accepted send replaces an older failure, and says acceptance is not delivery", () => {
  const traces = [
    { stage: "neon_webhook", ok: true, origin: "ok", at: "2027-01-01T11:50:00.000Z", wamid: "wamid.x" },
    { stage: "neon_webhook", ok: false, origin: "whatsapp", summary: "Meta refused the message (error 132001).", at: "2027-01-01T11:30:00.000Z", hint: "Template." },
  ];
  const verdict = summariseDiagnosis({ checks: [], traces, now: NOW });
  assert.equal(verdict.origin, "ok");
  assert.match(verdict.summary, /accepted the latest code/);
  assert.match(verdict.summary, /delivery failed/);
});

test("a newer failure is shown even after an older success", () => {
  const traces = [
    { stage: "neon_webhook", ok: false, origin: "whatsapp", summary: "Meta refused the message (error 131042).", at: "2027-01-01T11:50:00.000Z" },
    { stage: "neon_webhook", ok: true, origin: "ok", at: "2027-01-01T11:30:00.000Z" },
  ];
  const verdict = summariseDiagnosis({ checks: [], traces, now: NOW });
  assert.equal(verdict.origin, "whatsapp");
  assert.match(verdict.summary, /131042/);
});

test("Neon's own accepted step does not count as the final result", () => {
  const traces = [
    { stage: "neon_send_otp", ok: true, origin: "ok", at: "2027-01-01T11:57:00.000Z" },
    { stage: "neon_webhook", ok: false, origin: "whatsapp", summary: "Meta refused the message (error 131030).", at: "2027-01-01T11:56:00.000Z" },
  ];
  const verdict = summariseDiagnosis({ checks: [], traces, now: NOW });
  assert.equal(verdict.origin, "whatsapp");
  assert.match(verdict.summary, /131030/);
});

test("with no live failure, the latest failed trace gives the origin", () => {
  const traces = [
    { stage: "neon_webhook", ok: false, origin: "whatsapp", summary: "Meta refused the message (error 131030).", at: "2027-01-01T11:30:00.000Z", hint: "Allowed list." },
    { stage: "otp_endpoint", ok: true, origin: "ok", at: "2027-01-01T09:00:00.000Z" },
  ];
  const verdict = summariseDiagnosis({ checks: [], traces, now: NOW });
  assert.equal(verdict.origin, "whatsapp");
  assert.match(verdict.summary, /131030/);
});

/* ---------- the report, against fake Meta and Neon ---------- */

function fakeFetch(routes) {
  return async (url) => {
    for (const [match, body, status = 200] of routes) {
      if (url.includes(match)) {
        return { ok: status < 400, status, json: async () => body };
      }
    }
    throw new Error(`unexpected request in test: ${url}`);
  };
}

const REPORT_ENV = {
  WHATSAPP_ACCESS_TOKEN: SECRET_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID: "1234567890",
  WHATSAPP_BUSINESS_ACCOUNT_ID: "WABA99",
  NEON_AUTH_BASE_URL: "https://auth.example.neon.tech/",
};

test("the report finds a template approved in the wrong language, from Meta's own data", async () => {
  const report = await buildDiagnosticsReport({
    env: REPORT_ENV,
    now: NOW,
    fetchImpl: fakeFetch([
      ["/1234567890?fields", { display_phone_number: "+234 800 000 0000", status: "CONNECTED", quality_rating: "GREEN" }],
      ["/message_templates", { data: [{ name: "otp", language: "en", status: "APPROVED", category: "AUTHENTICATION" }] }],
      [".well-known/jwks.json", { keys: [{ kid: "k1" }] }],
    ]),
  });
  const template = report.checks.find(c => c.id === "meta_otp_template");
  assert.equal(template.ok, false);
  assert.equal(template.origin, "whatsapp");
  assert.match(template.detail, /exists only as en \(APPROVED, AUTHENTICATION\)/);
  assert.equal(report.verdict.origin, "whatsapp");
  assert.equal(report.verdict.originLabel, "WhatsApp (Meta)");
});

test("the report names an invalid token as WhatsApp, with the token hint, and never shows the token", async () => {
  const report = await buildDiagnosticsReport({
    env: REPORT_ENV,
    now: NOW,
    fetchImpl: fakeFetch([
      ["/1234567890?fields", { error: { code: 190, message: "Invalid OAuth access token." } }, 401],
      ["/message_templates", { data: [] }],
      [".well-known/jwks.json", { keys: [{ kid: "k1" }] }],
    ]),
  });
  const phone = report.checks.find(c => c.id === "meta_phone_number");
  assert.equal(phone.ok, false);
  assert.match(phone.hint, /permanent System User token/);
  assert.equal(report.verdict.origin, "whatsapp");
  assert.ok(!JSON.stringify(report).includes(SECRET_TOKEN), "the report must never contain the token");
});

test("missing Netlify settings are reported as our setup, and the Meta checks are skipped", async () => {
  const report = await buildDiagnosticsReport({
    env: { NEON_AUTH_BASE_URL: "https://auth.example.neon.tech" },
    now: NOW,
    fetchImpl: fakeFetch([[".well-known/jwks.json", { keys: [{ kid: "k1" }] }]]),
  });
  const config = report.checks.find(c => c.id === "config_whatsapp");
  assert.equal(config.ok, false);
  assert.match(config.detail, /WHATSAPP_ACCESS_TOKEN/);
  assert.equal(report.checks.find(c => c.id === "meta_phone_number").ok, null);
  assert.equal(report.verdict.origin, "our_config");
  assert.equal(report.config.whatsapp.accessTokenSet, false);
});

test("a Meta outage is reported as the network, with the trace history unavailable noted", async () => {
  const report = await buildDiagnosticsReport({
    env: REPORT_ENV,
    now: NOW,
    tracesError: "The trace history could not be read from the database.",
    fetchImpl: async () => { throw new Error("fetch failed"); },
  });
  const phone = report.checks.find(c => c.id === "meta_phone_number");
  assert.equal(phone.origin, "network");
  assert.equal(phone.ok, false);
  assert.equal(report.tracesError, "The trace history could not be read from the database.");
});

/* ---------- the test send ---------- */

test("a test send rejects a number that isn't valid, without sending", async () => {
  let sent = false;
  const out = await runTestSend({ phone: "12", sendImpl: async () => { sent = true; return { ok: true }; } });
  assert.ok(out.error);
  assert.equal(sent, false);
});

test("a test send goes through the WhatsApp path, and never returns the code", async () => {
  let call = null;
  const out = await runTestSend({
    phone: "0810 334 6220",
    code: "908172",
    sendImpl: async (msg) => { call = msg; return { ok: true, id: "wamid.t1", messageStatus: "accepted" }; },
  });
  assert.equal(call.channel, "whatsapp");
  assert.equal(call.destination, "+2348103346220");
  assert.equal(call.code, "908172", "the code is sent");
  assert.equal(out.ok, true);
  assert.equal(out.stage, "diagnostics_test");
  assert.equal(out.phone, "+•••6220");
  assert.ok(!JSON.stringify(out).includes("908172"), "the code is never returned");
});

test("a test send that Meta refuses is classified as WhatsApp, with the error", async () => {
  const out = await runTestSend({
    phone: "+2348103346220",
    sendImpl: async () => ({ ok: false, status: 400, code: 131030, error: "Recipient phone number not in allowed list" }),
  });
  assert.equal(out.origin, "whatsapp");
  assert.equal(out.metaCode, "131030");
});

/* ---------- the Neon receiver refuses unsigned requests ---------- */

test("an unsigned webhook request is refused with 401 and explained in the log, without a database write", async () => {
  const { value: res, lines } = await captureLogs(() => handlerWebhook(fakeRequest("https://mosphat.com.ng/api/neon-phone-webhook", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event_type: "send.otp" }),
  })));
  assert.equal(res.status, 401);
  assert.match(lines.join("\n"), /OTP trace · Neon → WhatsApp delivery · FAILED · origin=neon/);
  assert.match(lines.join("\n"), /signature headers/);
});

/* A correctly signed Neon event, with a key the test generates and serves itself. */
async function signedNeonRequest(payload, kid) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  const jwk = { ...publicKey.export({ format: "jwk" }), kid };
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const headerB64 = Buffer.from(JSON.stringify({ alg: "EdDSA", kid })).toString("base64url");
  const payloadB64 = Buffer.from(rawBody, "utf8").toString("base64url");
  const signingInput = `${headerB64}.${Buffer.from(`${timestamp}.${payloadB64}`, "utf8").toString("base64url")}`;
  const sig = crypto.sign(null, Buffer.from(signingInput), privateKey).toString("base64url");
  return {
    jwk,
    request: fakeRequest("https://mosphat.com.ng/api/neon-phone-webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "neon-better-auth-signature": `${headerB64}..${sig}`,
        "neon-better-auth-signature-kid": kid,
        "neon-better-auth-timestamp": timestamp,
      },
      body: rawBody,
    }),
  };
}

/* Run with the WhatsApp variables cleared and Neon's URL set, then put them back. */
async function withNeonReceiver(jwkHolder, run) {
  const keys = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "NEON_AUTH_BASE_URL", "DATABASE_URL"];
  const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  const savedFetch = globalThis.fetch;
  for (const k of keys) delete process.env[k];
  process.env.NEON_AUTH_BASE_URL = "https://auth.example.test";
  globalThis.fetch = async (url) => {
    if (String(url).endsWith("/.well-known/jwks.json")) {
      return { ok: true, status: 200, json: async () => ({ keys: [jwkHolder.jwk] }) };
    }
    throw new Error(`unexpected fetch in test: ${url}`);
  };
  try {
    return await run();
  } finally {
    globalThis.fetch = savedFetch;
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

test("a signed send.otp event with WhatsApp not configured is refused as our setup, and the code never reaches the log", async () => {
  const holder = {};
  const { jwk, request } = await signedNeonRequest({
    event_type: "send.otp",
    event_id: `evt-setup-${Date.now()}`,
    event_data: { otp_code: "112233", phone_number: "+2348103346220", expires_in: 300 },
    user: { name: "Ada" },
  }, "test-kid-1");
  holder.jwk = jwk;
  const { value: res, lines } = await withNeonReceiver(holder, () => captureLogs(() => handlerWebhook(request)));
  assert.equal(res.status, 502, "Neon is told the send failed, so it does not report success");
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.delivered, false);
  assert.ok(!JSON.stringify(body).includes("112233"), "the code must not be echoed back");
  const text = lines.join("\n");
  assert.match(text, /OTP trace · Neon → WhatsApp delivery · FAILED · origin=our_config/);
  assert.match(text, /phone=\+•••6220/);
  assert.ok(!text.includes("112233"), "the code must not appear in the logs");
});

test("after WhatsApp refuses a code, a retry of the same Neon event is tried again, not answered as a duplicate", async () => {
  const eventId = `evt-retry-${Date.now()}`;
  const payload = {
    event_type: "send.otp",
    event_id: eventId,
    event_data: { otp_code: "445566", phone_number: "+2348103346220", expires_in: 300 },
    user: { name: "Ada" },
  };
  const first = await signedNeonRequest(payload, "test-kid-retry-1");
  const holderA = { jwk: first.jwk };
  const a = await withNeonReceiver(holderA, () => captureLogs(() => handlerWebhook(first.request)));
  assert.equal(a.value.status, 502);

  const second = await signedNeonRequest(payload, "test-kid-retry-2");
  const holderB = { jwk: second.jwk };
  const b = await withNeonReceiver(holderB, () => captureLogs(() => handlerWebhook(second.request)));
  assert.equal(b.value.status, 502, "the retry is attempted, so it fails again rather than reporting duplicate");
  const body = await b.value.json();
  assert.equal(body.duplicate, undefined);
  assert.match(b.lines.join("\n"), /OTP trace · Neon → WhatsApp delivery · FAILED/);
});

test("a signed send.otp event with no phone is refused as Neon's payload, and names the fields it did get, not their values", async () => {
  const holder = {};
  const { jwk, request } = await signedNeonRequest({
    event_type: "send.otp",
    event_id: `evt-nophone-${Date.now()}`,
    event_data: { otp_code: "998877", expires_in: 300 },
  }, "test-kid-2");
  holder.jwk = jwk;
  const { value: res, lines } = await withNeonReceiver(holder, () => captureLogs(() => handlerWebhook(request)));
  assert.equal(res.status, 400);
  const text = lines.join("\n");
  assert.match(text, /Fields received: otp_code, expires_in/);
  assert.ok(!text.includes("998877"), "the code must not appear in the logs");
});
