/* Admin report: where does a verification code fail?
 *
 * GET  /api/otp-diagnostics       → configuration flags, live checks against
 *                                   Meta and Neon, recent traces, and one
 *                                   verdict naming the origin (our code, our
 *                                   setup, Neon, WhatsApp, or the network).
 * POST /api/otp-diagnostics       → { phone } sends one real diagnostic code
 *                                   through the same WhatsApp path the booking
 *                                   uses, and classifies the answer. The code is
 *                                   never returned.
 *
 * Admin only. Returns flags and Meta's own error text, never a token. */

import { neon } from "@neondatabase/serverless";
import crypto from "node:crypto";
import { requireAdmin } from "./_lib/auth.mjs";
import { badRequest, getDatabaseUrl, getWhatsAppConfig, json } from "./_lib/env.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import {
  META_ERROR_HINTS,
  ORIGINS,
  buildTrace,
  classifySendResult,
  maskPhone,
  readOtpTraces,
  recordOtpTrace,
  summariseDiagnosis,
} from "./_lib/otp-diagnosis.mjs";
import { sendOtpMessage } from "./_lib/notifications.mjs";
import { parsePhoneNumber } from "./_lib/validate.mjs";
import { OTP_TEMPLATE_LANGUAGE } from "./_lib/whatsapp.mjs";

const TIMEOUT_MS = 8000;
const RECENT_LIMIT = 30;

async function withTimeout(run) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/* One read-only Graph call. Failures come back as data, never as a throw. */
async function graphGet(path, { config, fetchImpl }) {
  const url = `https://graph.facebook.com/${config.apiVersion}/${path}`;
  try {
    return await withTimeout(async (signal) => {
      const res = await fetchImpl(url, {
        headers: { Authorization: `Bearer ${config.accessToken}` },
        signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.error) {
        return {
          ok: false,
          status: res.status,
          code: data?.error?.code || null,
          message: data?.error?.message || `Meta returned HTTP ${res.status}`,
        };
      }
      return { ok: true, data };
    });
  } catch (err) {
    return { ok: false, network: true, message: err?.name === "AbortError" ? "timed out" : String(err?.message || err) };
  }
}

function graphFailure(res) {
  if (res.network) return { origin: "network", detail: `Could not reach Meta (${res.message}).`, hint: "Usually temporary. Retry shortly." };
  const hint = META_ERROR_HINTS[Number(res.code)] || "Look up this error code in Meta's WhatsApp error reference.";
  return { origin: "whatsapp", detail: `Meta said: ${res.message}${res.code ? ` (error ${res.code})` : ""}.`, hint };
}

/* The configuration and live checks. Each check names its origin, so the
   verdict can point at the right place. `ok: null` means "not checked". */
export async function buildDiagnosticsReport({
  env = process.env,
  fetchImpl = fetch,
  traces = [],
  tracesError = null,
  now = Date.now(),
} = {}) {
  const wa = getWhatsAppConfig(env);
  const neonBase = String(env.NEON_AUTH_BASE_URL || "").replace(/\/+$/, "");
  const otpName = wa.templates.otp;
  const haveMeta = Boolean(wa.accessToken && wa.phoneNumberId);

  const config = {
    whatsapp: {
      accessTokenSet: Boolean(wa.accessToken),
      phoneNumberIdSet: Boolean(wa.phoneNumberId),
      businessAccountIdSet: Boolean(wa.businessAccountId),
      appSecretSet: Boolean(wa.appSecret),
      verifyTokenSet: Boolean(wa.verifyToken),
      apiVersion: wa.apiVersion,
      otpTemplate: otpName,
      otpLanguage: OTP_TEMPLATE_LANGUAGE,
      bookingTemplateLanguage: wa.templateLanguage,
    },
    neon: { authBaseUrlSet: Boolean(neonBase), webhookPath: "/api/neon-phone-webhook" },
  };

  const checks = [];

  const missing = [!wa.accessToken && "WHATSAPP_ACCESS_TOKEN", !wa.phoneNumberId && "WHATSAPP_PHONE_NUMBER_ID"].filter(Boolean);
  checks.push({
    id: "config_whatsapp",
    label: "WhatsApp token and phone-number ID are set",
    origin: "our_config",
    ok: missing.length === 0,
    detail: missing.length ? `Missing in Netlify: ${missing.join(", ")}.` : "Both are set.",
    hint: missing.length ? "Set them in Netlify (Production), then redeploy." : "",
  });

  checks.push({
    id: "config_neon",
    label: "Neon Auth URL is set (the webhook needs it to check signatures)",
    origin: "our_config",
    ok: Boolean(neonBase),
    detail: neonBase ? "NEON_AUTH_BASE_URL is set." : "NEON_AUTH_BASE_URL is missing in Netlify.",
    hint: neonBase ? "" : "Set it to the Neon Auth URL of this project, then redeploy.",
  });

  /* Does the phone number exist and does the token work? */
  if (!haveMeta) {
    checks.push({ id: "meta_phone_number", label: "Meta accepts the token and phone-number ID", origin: "whatsapp", ok: null, detail: "Skipped: token or phone-number ID is missing.", hint: "" });
  } else {
    const res = await graphGet(`${encodeURIComponent(wa.phoneNumberId)}?fields=display_phone_number,verified_name,status,quality_rating`, { config: wa, fetchImpl });
    if (res.ok) {
      const connected = !res.data.status || res.data.status === "CONNECTED";
      checks.push({
        id: "meta_phone_number",
        label: "Meta accepts the token and phone-number ID",
        origin: "whatsapp",
        ok: connected,
        detail: `${res.data.display_phone_number || "Number"} · status ${res.data.status || "unknown"} · quality ${res.data.quality_rating || "unknown"}.`,
        hint: connected ? "" : "The number is not CONNECTED in Meta. Check API Setup and Account Quality.",
      });
    } else {
      checks.push({ id: "meta_phone_number", label: "Meta accepts the token and phone-number ID", ...graphFailure(res), ok: false });
    }
  }

  /* Is the OTP template approved, in the language we send, as Authentication? */
  const wabaSet = Boolean(wa.businessAccountId);
  if (!haveMeta || !wabaSet) {
    checks.push({
      id: "meta_otp_template",
      label: `The "${otpName}" template is approved in English (US) as Authentication`,
      origin: "whatsapp",
      ok: null,
      detail: wabaSet ? "Skipped: token or phone-number ID is missing." : "Set WHATSAPP_BUSINESS_ACCOUNT_ID to have this checked automatically.",
      hint: "",
    });
  } else {
    const res = await graphGet(
      `${encodeURIComponent(wa.businessAccountId)}/message_templates?name=${encodeURIComponent(otpName)}&fields=name,language,status,category`,
      { config: wa, fetchImpl },
    );
    if (!res.ok) {
      checks.push({ id: "meta_otp_template", label: `The "${otpName}" template is approved`, ...graphFailure(res), ok: false });
    } else {
      const matches = (res.data.data || []).filter(t => t.name === otpName);
      const exact = matches.find(t => t.language === OTP_TEMPLATE_LANGUAGE);
      const found = matches.map(t => `${t.language} (${t.status}, ${t.category})`).join(", ");
      let ok = false;
      let detail;
      let hint = "";
      if (!matches.length) {
        detail = `No template named "${otpName}" exists on this WhatsApp Business account.`;
        hint = `Create an Authentication template named "${otpName}" with a Copy code button, in English (US).`;
      } else if (!exact) {
        detail = `"${otpName}" exists only as ${found}. The OTP send uses ${OTP_TEMPLATE_LANGUAGE}.`;
        hint = `Approve the template in English (US) (${OTP_TEMPLATE_LANGUAGE}), then retry.`;
      } else if (exact.status !== "APPROVED") {
        detail = `"${otpName}" (${OTP_TEMPLATE_LANGUAGE}) is ${exact.status}, not APPROVED.`;
        hint = "Wait for Meta's review, or fix what Meta flagged in WhatsApp Manager.";
      } else if (exact.category !== "AUTHENTICATION") {
        detail = `"${otpName}" is in category ${exact.category}; one-time codes need AUTHENTICATION.`;
        hint = "Create the template again in the Authentication category.";
      } else {
        ok = true;
        detail = `"${otpName}" (${OTP_TEMPLATE_LANGUAGE}) is APPROVED as Authentication.`;
      }
      checks.push({ id: "meta_otp_template", label: `The "${otpName}" template is approved in English (US) as Authentication`, origin: "whatsapp", ok, detail, hint });
    }
  }

  /* Can we reach Neon's public keys, which the webhook needs to trust Neon? */
  if (!neonBase) {
    checks.push({ id: "neon_keys", label: "Neon's public keys can be downloaded", origin: "our_config", ok: null, detail: "Skipped: NEON_AUTH_BASE_URL is missing.", hint: "" });
  } else {
    try {
      const res = await withTimeout(signal => fetchImpl(`${neonBase}/.well-known/jwks.json`, { signal }));
      const data = res.ok ? await res.json().catch(() => ({})) : null;
      const keys = Array.isArray(data?.keys) ? data.keys.length : 0;
      checks.push({
        id: "neon_keys",
        label: "Neon's public keys can be downloaded",
        origin: "network",
        ok: res.ok && keys > 0,
        detail: res.ok ? `${keys} key(s) published.` : `Neon answered HTTP ${res.status}.`,
        hint: res.ok && keys > 0 ? "" : "Check NEON_AUTH_BASE_URL and that the Neon Auth project is live.",
      });
    } catch (err) {
      checks.push({
        id: "neon_keys",
        label: "Neon's public keys can be downloaded",
        origin: "network",
        ok: false,
        detail: `Could not reach Neon (${err?.name === "AbortError" ? "timed out" : String(err?.message || err)}).`,
        hint: "Check NEON_AUTH_BASE_URL and the network.",
      });
    }
  }

  const verdict = summariseDiagnosis({ checks, traces, now });

  return {
    checkedAt: new Date(now).toISOString(),
    verdict: { ...verdict, originLabel: ORIGINS[verdict.origin] || verdict.origin },
    checks,
    config,
    recent: traces.slice(0, RECENT_LIMIT).map(t => buildTrace({
      at: t.at, stage: t.stage, ok: t.ok, origin: t.origin, summary: t.summary,
      hint: t.hint, phone: t.phone, status: t.status, metaCode: t.metaCode,
      reason: t.reason, wamid: t.wamid, messageStatus: t.messageStatus,
    })),
    tracesError,
  };
}

/* One real diagnostic send. The code is random, sent, and never returned. */
export async function runTestSend({ phone, sendImpl = sendOtpMessage, code = String(crypto.randomInt(0, 1000000)).padStart(6, "0") } = {}) {
  const parsed = parsePhoneNumber(String(phone || ""));
  if (!parsed.valid) return { error: parsed.error || "Enter a WhatsApp number in international format, for example +234…" };
  const result = await sendImpl({
    channel: "whatsapp",
    destination: parsed.e164,
    name: "Diagnostic test",
    code,
    expiresMinutes: 10,
  });
  return {
    ...classifySendResult(result),
    stage: "diagnostics_test",
    phone: maskPhone(parsed.e164),
  };
}

export default async (req) => {
  const method = String(req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") return badRequest("Method not allowed.", 405);

  const limited = rateLimit(req, { name: "otp-diagnostics", limit: 20, windowMs: 10 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const admin = await requireAdmin(req);
  if (admin.error) return admin.error;

  const dbUrl = getDatabaseUrl();
  const sql = dbUrl ? neon(dbUrl) : null;

  try {
    if (method === "POST") {
      const body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") return badRequest("Invalid JSON body.");
      const test = await runTestSend({ phone: body.phone });
      if (test.error) return badRequest(test.error);
      await recordOtpTrace(buildTrace(test), { sql });
      return json({ ok: true, test: { ...test, originLabel: ORIGINS[test.origin] || test.origin } });
    }

    const history = sql
      ? await readOtpTraces(sql)
      : { traces: [], error: "DATABASE_URL is not set, so no trace history is available." };
    const report = await buildDiagnosticsReport({ traces: history.traces, tracesError: history.error });
    return json({ ok: true, ...report });
  } catch (err) {
    console.error("otp-diagnostics:", err?.message || err);
    return badRequest("The diagnostic report could not be built. Check the function log.", 500);
  }
};
