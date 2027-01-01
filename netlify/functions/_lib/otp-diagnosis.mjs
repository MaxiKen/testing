/* Where did a verification code fail? Our code, our setup, Neon, WhatsApp or
   the network between Netlify and Meta?

   Every step of a code send produces one trace: a short, fixed-shape record
   with a stage, an origin and a plain-English hint. Traces are written as one
   log line (Netlify function logs, search "OTP trace") and as an Activity log
   row of type "otp". The admin report at /api/otp-diagnostics reads them back
   together with live checks against Meta and Neon.

   Rules:
   - A trace never contains the code, a token, or a full phone number.
   - Building or writing a trace never throws into the flow it describes.
   - Origins are a closed set, so the report can always say one of them. */

import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl } from "./env.mjs";
import { cleanText, ensureActivityReady, query, recordActivity } from "./activity.mjs";

export const ORIGINS = {
  ok: "No fault found",
  our_code: "Our code",
  our_config: "Our setup (Netlify settings)",
  neon: "Neon (phone sign-in)",
  whatsapp: "WhatsApp (Meta)",
  network: "Network between Netlify and Meta or Neon",
};

export const STAGES = {
  otp_endpoint: "Website code (/api/otp)",
  neon_send_otp: "Neon sign-in code request",
  neon_webhook: "Neon → WhatsApp delivery",
  diagnostics_test: "Diagnostic test send",
};

/* Meta error codes we can explain. Anything else shows Meta's own message. */
export const META_ERROR_HINTS = {
  100: "Meta rejected a request parameter. Check WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_GRAPH_API_VERSION.",
  190: "The access token is invalid or expired. Replace WHATSAPP_ACCESS_TOKEN with a permanent System User token.",
  368: "WhatsApp has temporarily blocked sending from this account over a policy issue. Check Account Quality in Meta.",
  130429: "WhatsApp's rate limit was reached. Wait a few minutes and retry.",
  80007: "WhatsApp's rate limit was reached for this number. Wait a few minutes and retry.",
  131000: "Meta reported an internal error. It usually clears on retry.",
  131026: "Meta could not deliver to this number. It may not be on WhatsApp, or it has blocked the business.",
  131030: "The recipient is not on the app's allowed list. While the app is in Development mode, add the number under API Setup → To, or publish the app.",
  131056: "Too many messages to this number in a short time. Wait a few minutes and retry.",
  132000: "The parameter count doesn't match the approved template. The OTP template takes one body parameter and one button parameter.",
  132001: "No approved template with this name and language. The OTP template must be named \"otp\" (or WHATSAPP_TEMPLATE_OTP) and approved in English (US).",
  132012: "A parameter's format doesn't match the approved template.",
  132015: "Meta has paused the template. Check its status in WhatsApp Manager.",
  132016: "Meta has disabled the template. Create and approve a new OTP template.",
  133010: "The business phone number isn't registered or active. Check it under API Setup.",
};

const NETWORK_ERROR = /timed out|fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|socket|network/i;

export function maskPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length > 4 ? `+•••${digits.slice(-4)}` : "";
}

/* The masked phone from a JSON request body (Neon's send-otp request). */
export function maskPhoneFromJsonBody(text) {
  try {
    const parsed = JSON.parse(String(text || ""));
    return maskPhone(parsed?.phoneNumber || parsed?.phone || "");
  } catch {
    return "";
  }
}

/* Only the fields we mean to store, no empty values. */
export function buildTrace(fields = {}) {
  const keep = ["stage", "origin", "ok", "summary", "hint", "phone", "status", "metaCode", "reason", "wamid", "messageStatus", "eventId", "at"];
  const trace = {};
  for (const key of keep) {
    const value = fields[key];
    if (value !== undefined && value !== null && value !== "") trace[key] = value;
  }
  return trace;
}

const metaHint = (code) => META_ERROR_HINTS[Number(code)] || "";

/* Explain the result of sendOtpMessage / sendWhatsAppOtpTemplate. */
export function classifySendResult(result = {}) {
  if (result.ok) {
    return {
      ok: true,
      origin: "ok",
      summary: "WhatsApp accepted the message. Handset delivery is confirmed only by a later status update.",
      wamid: result.id || null,
      messageStatus: result.messageStatus || null,
    };
  }

  if (result.skipped) {
    const skipped = {
      whatsapp_not_configured: ["our_config", "WhatsApp isn't configured on the server.", "Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Netlify, then redeploy."],
      no_template: ["our_config", "No OTP template name is set.", "Check WHATSAPP_TEMPLATE_OTP, or leave it unset to use \"otp\"."],
      invalid_phone: ["our_code", "The stored phone number can't be turned into a WhatsApp number.", "Check the number saved on the profile (international format)."],
      empty_code: ["our_code", "The code that would be sent was empty.", ""],
    }[result.reason];
    const [origin, summary, hint] = skipped || ["our_code", `Send was skipped: ${result.reason || "unknown reason"}.`, ""];
    return { ok: false, origin, reason: result.reason || null, summary, hint };
  }

  const message = cleanText(result.error, 200);
  if (result.code) {
    const hint = metaHint(result.code);
    return {
      ok: false,
      origin: "whatsapp",
      metaCode: String(result.code),
      status: result.status || null,
      summary: `Meta refused the message (error ${result.code}${message ? `: ${message}` : ""}).`,
      hint: hint || "Look up this error code in Meta's WhatsApp error reference.",
    };
  }

  if (typeof result.status === "number") {
    return {
      ok: false,
      origin: "whatsapp",
      status: result.status,
      summary: `Meta answered HTTP ${result.status}${message ? `: ${message}` : ""}.`,
      hint: result.status >= 500 ? "WhatsApp's service returned an error. Retry shortly." : "Meta rejected the request. Check the token and phone-number ID.",
    };
  }

  if (NETWORK_ERROR.test(message)) {
    return {
      ok: false,
      origin: "network",
      summary: `Netlify could not get a response from WhatsApp (${message || "no detail"}).`,
      hint: "Usually temporary. If it repeats, check Netlify's outbound access and the Meta API status.",
    };
  }

  return {
    ok: false,
    origin: "our_code",
    summary: `Our code raised an error while sending${message ? `: ${message}` : "."}`,
    hint: "This is a bug on our side. The message above says where; check the function log.",
  };
}

/* Neon's send-otp answer, as seen by the auth proxy. */
export function classifyNeonSendOtp({ status, body = "" } = {}) {
  if (status >= 200 && status < 300) {
    return {
      ok: true,
      origin: "ok",
      status,
      summary: "Neon accepted the code request. Neon should now call our webhook to send the code.",
    };
  }
  let message = "";
  try { message = cleanText(JSON.parse(String(body))?.message, 160); } catch { /* not JSON */ }
  const base = { ok: false, origin: "neon", status, summary: `Neon refused the code request (HTTP ${status})${message ? `: ${message}` : "."}` };
  if (status === 404 || status === 405) {
    return { ...base, hint: "Neon doesn't offer phone sign-in here. Phone Authentication is probably switched off (docs/phone-auth.md, step 1)." };
  }
  if (status === 400 || status === 422) {
    return { ...base, hint: "Neon rejected the request. If the message mentions the webhook, our receiver failed; see the matching \"Neon → WhatsApp delivery\" trace." };
  }
  if (status === 401 || status === 403) {
    return { ...base, hint: "Neon refused the request as unauthorised. Check NEON_AUTH_BASE_URL." };
  }
  if (status === 429) {
    return { ...base, hint: "Neon's rate limit was reached. Wait a few minutes." };
  }
  return { ...base, hint: "Neon returned a server error. Retry shortly." };
}

/* Why a webhook request was not accepted, from verifyNeonWebhook's reason. */
export function classifyNeonWebhookReason(reason) {
  const table = {
    no_auth_config: ["our_config", "NEON_AUTH_BASE_URL is not set, so the receiver can't check Neon's signature.", "Set NEON_AUTH_BASE_URL in Netlify to the Neon Auth URL of this project."],
    jwks_error: ["network", "The receiver could not download Neon's public keys.", "Check NEON_AUTH_BASE_URL and that the Neon Auth project is live."],
    missing_headers: ["neon", "The request has no Neon signature headers. It did not come from Neon's webhook, or Neon renamed its headers.", ""],
    stale_timestamp: ["neon", "The event is more than five minutes old, or the clocks disagree.", "Neon may have retried a late event. Check the webhook delivery log in the Neon console."],
    unknown_kid: ["our_config", "Neon signed the event with a key this receiver doesn't know.", "Check that NEON_AUTH_BASE_URL belongs to the same Neon project as the webhook."],
    bad_signature: ["our_config", "The signature doesn't match Neon's key for this project.", "Check that NEON_AUTH_BASE_URL belongs to the same Neon project as the webhook."],
  };
  const [origin, summary, hint] = table[reason] || ["our_code", `Signature check failed (${reason || "unknown"}).`, ""];
  return { ok: false, origin, reason: reason || "unknown", summary, hint };
}

/* One log line, and (when a database is reachable) one Activity log row. */
export function formatTrace(trace = {}) {
  const parts = [
    `OTP trace · ${STAGES[trace.stage] || trace.stage || "?"}`,
    trace.ok ? "ok" : "FAILED",
    `origin=${trace.origin || "?"}`,
  ];
  if (trace.phone) parts.push(`phone=${trace.phone}`);
  if (trace.summary) parts.push(trace.summary);
  if (trace.hint) parts.push(`hint: ${trace.hint}`);
  if (trace.metaCode) parts.push(`meta_code=${trace.metaCode}`);
  if (trace.reason) parts.push(`reason=${trace.reason}`);
  if (trace.wamid) parts.push(`wamid=${trace.wamid}`);
  return parts.join(" · ");
}

/* Never throws: a trace must not change the result of the send it describes. */
export async function recordOtpTrace(fields = {}, { sql } = {}) {
  try {
    const trace = buildTrace({ ...fields, at: new Date().toISOString() });
    if (!trace.stage) return false;
    if (trace.ok) console.log(formatTrace(trace));
    else console.warn(formatTrace(trace));

    const client = sql || (getDatabaseUrl() ? neon(getDatabaseUrl()) : null);
    if (!client) return false;
    const detail = `${STAGES[trace.stage] || trace.stage}: ${trace.ok ? "accepted" : "failed"} (${ORIGINS[trace.origin] || trace.origin}). ${trace.summary || ""}`;
    return await recordActivity(client, { type: "otp", detail, path: "/api/otp-diagnostics", meta: trace });
  } catch (err) {
    console.warn("OTP trace not recorded:", err?.message || err);
    return false;
  }
}

/* Recent traces, newest first, for the report. Never throws; returns an error
   string instead so the report can say the history is unavailable. */
export async function readOtpTraces(sql, { limit = 100 } = {}) {
  try {
    await ensureActivityReady(sql);
    const rows = await query(
      sql,
      `SELECT created_at, meta FROM activity_log
       WHERE type = 'otp' AND created_at > NOW() - INTERVAL '2 days'
       ORDER BY created_at DESC LIMIT $1`,
      [Math.min(200, Math.max(1, Number(limit) || 100))],
    );
    return { traces: rows.map(row => ({ ...(row.meta || {}), at: row.meta?.at || row.created_at })), error: null };
  } catch (err) {
    console.warn("otp traces unavailable:", err?.message || err);
    return { traces: [], error: "The trace history could not be read from the database." };
  }
}

const PAIR_WINDOW_MS = 2 * 60 * 1000;
const RECENT_MS = 24 * 60 * 60 * 1000;

/* A Neon send that Neon accepted, with no matching webhook for the same number
   close in time, means Neon did not reach our receiver. */
export function findUnmatchedNeonSends(traces = [], now = Date.now()) {
  const sends = traces.filter(t => t.stage === "neon_send_otp" && t.ok);
  const hooks = traces.filter(t => t.stage === "neon_webhook");
  return sends.filter(send => {
    const at = Date.parse(send.at);
    if (!Number.isFinite(at) || now - at > RECENT_MS) return false;
    return !hooks.some(hook => hook.phone === send.phone
      && Math.abs(Date.parse(hook.at) - at) <= PAIR_WINDOW_MS);
  });
}

/* Combine live checks and recent traces into one verdict. Live configuration
   problems come first, because they explain everything else. */
export function summariseDiagnosis({ checks = [], traces = [], now = Date.now() } = {}) {
  const failing = checks.filter(check => check.ok === false);
  const order = ["our_config", "whatsapp", "neon", "network", "our_code"];
  for (const origin of order) {
    const hit = failing.find(check => check.origin === origin);
    if (hit) return { origin, summary: `${ORIGINS[origin]}: ${hit.label}. ${hit.detail}`, hint: hit.hint || "" };
  }

  const unmatched = findUnmatchedNeonSends(traces, now);
  if (unmatched.length) {
    return {
      origin: "neon",
      summary: `${ORIGINS.neon}: Neon accepted a code request for ${unmatched[0].phone} but our webhook never received it.`,
      hint: "Check the send.otp webhook URL, that it is enabled, and its delivery log in the Neon console.",
    };
  }

  /* The newest send decides, so a failure that has since been fixed stops
     showing. Neon's "accepted" step is not the end of a send (the webhook
     is), so it is left out here. */
  const newest = traces
    .filter(t => Date.parse(t.at) >= now - RECENT_MS)
    .filter(t => !(t.stage === "neon_send_otp" && t.ok))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  if (newest && !newest.ok) {
    return {
      origin: newest.origin,
      summary: `${ORIGINS[newest.origin] || newest.origin}: ${newest.summary || "failed"} (${newest.at}).`,
      hint: newest.hint || "",
    };
  }
  if (newest) {
    return {
      origin: "ok",
      summary: `WhatsApp accepted the latest code (${newest.at}). Acceptance is not delivery: if no code arrived, check the Activity log for a "WhatsApp delivery failed" row after that time.`,
      hint: "",
    };
  }

  return {
    origin: "ok",
    summary: "Live checks pass and no recent code failed. Send a test code to confirm end to end.",
    hint: "",
  };
}
