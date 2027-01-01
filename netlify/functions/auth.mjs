import { badRequest, getAuthConfig, json } from "./_lib/env.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";
import { buildTrace, classifyNeonSendOtp, maskPhoneFromJsonBody, recordOtpTrace } from "./_lib/otp-diagnosis.mjs";

export default async (req) => {
  /* Password guessing: 30 attempts per 10 minutes from one address. Well above
     what a person needs, well below what a script wants. */
  const limited = rateLimit(req, { name: "auth", limit: 30, windowMs: 10 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  const { baseUrl } = getAuthConfig();
  if (!baseUrl) return badRequest("Sign-in isn't available right now. Please try again later.", 500);

  const url = new URL(req.url);
  // Strip leading /.netlify/functions/auth or /api/auth
  const subPath = url.pathname
    .replace(/^\/\.netlify\/functions\/auth/, "")
    .replace(/^\/api\/auth/, "") || "/get-session";

  const targetUrl = `${baseUrl}${subPath}${url.search}`;

  try {
    const headers = new Headers();
    const contentType = req.headers.get("content-type");
    const cookie = req.headers.get("cookie");
    const authHeader = req.headers.get("authorization");
    const origin = req.headers.get("origin");
    const referer = req.headers.get("referer");
    const reqBody = (req.method !== "GET" && req.method !== "HEAD")
      ? await req.text()
      : "";

    if (contentType) headers.set("content-type", contentType);
    else if (reqBody) headers.set("content-type", "application/json");
    if (cookie) headers.set("cookie", cookie);
    if (authHeader) headers.set("authorization", authHeader);
    if (origin) headers.set("origin", origin);
    else headers.set("origin", url.origin);
    if (referer) headers.set("referer", referer);

    const init = {
      method: req.method,
      headers,
      redirect: "manual",
    };

    if (reqBody) {
      init.body = reqBody;
    }

    const upstream = await fetch(targetUrl, init);
    const body = await upstream.text();

    /* Neon's answer to "send a sign-in code": the first hop of the WhatsApp
       code path, and the only place that sees it. Phone is masked. */
    if (req.method === "POST" && subPath === "/phone-number/send-otp") {
      await recordOtpTrace(buildTrace({
        stage: "neon_send_otp",
        ...classifyNeonSendOtp({ status: upstream.status, body }),
        phone: maskPhoneFromJsonBody(reqBody),
      }));
    }

    if (upstream.status >= 400) {
      console.error("Neon Auth error:", { targetUrl, status: upstream.status, body: body.slice(0, 500) });
    }

    const responseHeaders = new Headers();
    const upType = upstream.headers.get("content-type");
    if (upType) responseHeaders.set("content-type", upType);
    const cookies = typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
    if (cookies.length) {
      cookies.forEach(c => responseHeaders.append("set-cookie", c));
    } else {
      const setCookie = upstream.headers.get("set-cookie");
      if (setCookie) responseHeaders.set("set-cookie", setCookie);
    }
    responseHeaders.set("cache-control", "no-store");

    return new Response(body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: "Auth proxy failed." }, 502);
  }
};
