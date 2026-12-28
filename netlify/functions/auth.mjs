import { badRequest, getAuthConfig, json } from "./_lib/env.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";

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
    if (contentType) headers.set("content-type", contentType);
    else if (req.method !== "GET" && req.method !== "HEAD") headers.set("content-type", "application/json");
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

    if (req.method !== "GET" && req.method !== "HEAD") {
      init.body = await req.text();
    }

    const upstream = await fetch(targetUrl, init);
    const body = await upstream.text();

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

    /* Sign-out must end the browser session whatever happened upstream: if
       the upstream clearing cookies are lost, collapsed into one header, or
       never sent (upstream error), the session cookie would survive and the
       next /api/me would quietly sign the guest straight back in. Expire
       every cookie the browser actually sent — this site sets no cookies of
       its own, so at sign-out the jar holds only the sign-in cookies. The
       forwarded call above still invalidates the session server-side. */
    if (subPath === "/sign-out") expireCookiesFrom(req, responseHeaders, url);

    return new Response(body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error(err);
    const res = json({ ok: false, error: "Auth proxy failed." }, 502);
    if (subPath === "/sign-out") expireCookiesFrom(req, res.headers, url);
    return res;
  }
};

/* Expire each cookie named in the request's Cookie header: empty value,
   Max-Age=0 and an epoch Expires, at Path=/ (where session cookies live) and
   at Path=/api/auth (in case one was scoped there when set — browsers key
   cookies by path as well as name). Names only; values are never inspected
   beyond splitting the header the browser itself sent. */
function expireCookiesFrom(req, headers, url) {
  const raw = req.headers.get("cookie") || "";
  const secure =
    url.protocol === "https:" ||
    (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim() === "https";
  const seen = new Set();
  for (const part of raw.split(";")) {
    const name = part.split("=")[0].trim();
    if (!name || seen.has(name) || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) continue;
    seen.add(name);
    const tail = `Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
    headers.append("set-cookie", `${name}=; Path=/; ${tail}`);
    headers.append("set-cookie", `${name}=; Path=/api/auth; ${tail}`);
  }
}
