/* The Sendchamp client: the shapes it posts, the answers it treats as success,
 * and the three outcomes of "is this number on WhatsApp".
 *
 * Sendchamp returns HTTP 200 for a lot of refusals, so the assertions below are
 * mostly about the body rather than the status code — that is the part that is
 * easy to get wrong and expensive to get wrong (a refused send reported as a
 * success means a guest waits for a code that was never accepted).
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  checkWhatsAppNumber,
  normalizeSendchampPhone,
  sendSms,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from "../netlify/functions/_lib/sendchamp.mjs";

const config = {
  apiKey: "SC-test-key",
  baseUrl: "https://api.sendchamp.com/api/v1",
  whatsappSender: "2348100072678",
  smsSender: "Mosphat",
  smsRoute: "dnd",
};

function capture(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, body: init.body ? JSON.parse(init.body) : null });
    return { ok: answer.status < 400, status: answer.status, json: async () => answer.body };
  };
  return { calls, fetchImpl };
}

/* ---------- numbers ---------- */

test("a Nigerian number typed any way becomes the digits Sendchamp wants", () => {
  for (const shape of ["0810 007 2678", "+2348100072678", "2348100072678", "08100072678"]) {
    assert.equal(normalizeSendchampPhone(shape), "2348100072678", shape);
  }
  assert.equal(normalizeSendchampPhone("+44 7123 456789"), "447123456789");
  assert.equal(normalizeSendchampPhone(""), "");
  assert.equal(normalizeSendchampPhone("12345"), "");
});

/* ---------- the number check ---------- */

test("validation reports true, false and 'could not ask' separately", async () => {
  const yes = capture({ status: 200, body: { code: 200, status: "success", data: { is_valid: true, phone_number: "2348100072678" } } });
  assert.equal((await checkWhatsAppNumber("+2348100072678", { config, fetchImpl: yes.fetchImpl })).onWhatsApp, true);

  const no = capture({ status: 200, body: { code: 200, status: "success", data: { is_valid: false } } });
  assert.equal((await checkWhatsAppNumber("+2348100072678", { config, fetchImpl: no.fetchImpl })).onWhatsApp, false);

  /* "invalid phone number" is an answer about the number, not a broken setup. */
  const bad = capture({ status: 400, body: { code: 400, status: "failed", message: "invalid phone number" } });
  const invalid = await checkWhatsAppNumber("+2348100072678", { config, fetchImpl: bad.fetchImpl });
  assert.equal(invalid.onWhatsApp, false);
  assert.equal(invalid.reason, "invalid_phone");

  assert.equal(yes.calls[0].url, "https://api.sendchamp.com/api/v1/whatsapp/validate");
  assert.deepEqual(yes.calls[0].body, { phone_number: "2348100072678" });
});

test("a failed check is 'unknown', never a false accusation about the number", async () => {
  const broken = capture({ status: 500, body: { message: "boom" } });
  const res = await checkWhatsAppNumber("+2348100072678", { config, fetchImpl: broken.fetchImpl });
  assert.equal(res.ok, false);
  assert.equal(res.onWhatsApp, null, "null means say nothing to the guest");
});

test("without an API key nothing is sent and nothing is guessed", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: {} });
  const res = await checkWhatsAppNumber("+2348100072678", { config: { ...config, apiKey: "" }, fetchImpl });
  assert.equal(res.skipped, true);
  assert.equal(res.onWhatsApp, null);
  assert.equal(calls.length, 0, "no network call without a key");
});

/* ---------- WhatsApp sending ---------- */

test("a template message carries the sender, recipient, code and numbered body", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: { code: 200, status: "success", data: { provider_reference: "MN-1" } } });
  const res = await sendWhatsAppTemplate(
    { to: "08100072678", templateCode: "tpl-uuid", params: ["Ada Obi", "MSP-1A2B", "2026-02-01", "2026-02-03", "NGN 50,000"] },
    { config, fetchImpl },
  );

  assert.equal(res.ok, true);
  assert.equal(res.id, "MN-1");
  const body = calls[0].body;
  assert.equal(body.sender, "2348100072678");
  assert.equal(body.recipient, "2348100072678");
  assert.equal(body.type, "template");
  assert.equal(body.template_code, "tpl-uuid");
  assert.deepEqual(Object.keys(body.custom_data.Body), ["1", "2", "3", "4", "5"]);
  assert.equal(body.custom_data.Body["5"], "NGN 50,000");
});

test("an empty template parameter becomes a dash, because Meta refuses blanks", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: { code: 200, status: "success" } });
  await sendWhatsAppTemplate({ to: "+2348100072678", templateCode: "tpl", params: ["Ada", "", null] }, { config, fetchImpl });
  assert.deepEqual(calls[0].body.custom_data.Body, { "1": "Ada", "2": "—", "3": "—" });
});

test("a refusal inside a 200 is a failure, not a success", async () => {
  /* Sendchamp answers 200 with status "failed" for some refusals. Treating that
     as delivered is the bug this test exists to prevent. */
  const { fetchImpl } = capture({
    status: 200,
    body: { code: 400, status: "failed", message: "insufficient funds", errors: null },
  });
  const res = await sendWhatsAppTemplate({ to: "+2348100072678", templateCode: "tpl", params: ["x"] }, { config, fetchImpl });
  assert.equal(res.ok, false);
  assert.match(res.error, /insufficient funds/);
});

test("no configured sender means a skip, not a crash", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: {} });
  const res = await sendWhatsAppText({ to: "+2348100072678", text: "hello" }, { config: { ...config, whatsappSender: "" }, fetchImpl });
  assert.equal(res.skipped, true);
  assert.equal(res.reason, "no_sender");
  assert.equal(calls.length, 0);
});

test("plain text is capped and never posted empty", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: { code: 200, status: "success" } });
  const empty = await sendWhatsAppText({ to: "+2348100072678", text: "   " }, { config, fetchImpl });
  assert.equal(empty.skipped, true);
  assert.equal(calls.length, 0);

  await sendWhatsAppText({ to: "+2348100072678", text: "x".repeat(9000) }, { config, fetchImpl });
  assert.equal(calls[0].body.message.length, 4096);
});

test("SMS posts the listed shape with the transactional route", async () => {
  const { calls, fetchImpl } = capture({ status: 200, body: { code: 200, status: "success", data: { id: "MN-SMS-1" } } });
  const res = await sendSms({ to: "+2348100072678", text: "Your code is 123456" }, { config, fetchImpl });
  assert.equal(res.ok, true);
  assert.deepEqual(calls[0].body.to, ["2348100072678"]);
  assert.equal(calls[0].body.sender_name, "Mosphat");
  assert.equal(calls[0].body.route, "dnd");
});

test("a network failure is returned, never thrown into the booking", async () => {
  const fetchImpl = async () => { throw new Error("socket hang up"); };
  const res = await sendWhatsAppTemplate({ to: "+2348100072678", templateCode: "tpl", params: ["x"] }, { config, fetchImpl });
  assert.equal(res.ok, false);
  assert.match(res.error, /socket hang up/);
});
