/* Two cheap defences every public endpoint shares.

   netlify functions are short-lived and can run on several instances at once,
   so the counter below lives in memory per instance: it is a speed bump for a
   script hammering one endpoint, not a billing-grade quota. Everything that
   matters is still validated against the database (the booking overlap check,
   the account gate, the Paystack signature).

   rejectCrossOrigin() is the CSRF guard: a write that arrives from another site
   is refused even if the browser attached the session cookie. Requests with no
   Origin header (curl, server-to-server, the Paystack webhook) are left alone —
   the webhook has its own HMAC check. */
import { json } from "./env.mjs";

const buckets = new Map();

function clientIp(req) {
  const headers = req.headers;
  return (
    headers.get("x-nf-client-connection-ip") ||
    (headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown"
  );
}

/* Sweep expired buckets now and then so the map cannot grow without bound. */
function sweep(now) {
  if (buckets.size < 500) return;
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
}

/* Returns a 429 Response when the caller is over the limit, otherwise null. */
export function rateLimit(req, { name, limit, windowMs, message = "Too many requests. Please wait a moment and try again." }) {
  const now = Date.now();
  sweep(now);
  const key = `${name}:${clientIp(req)}`;
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  bucket.count += 1;
  if (bucket.count <= limit) return null;

  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  const res = json({ ok: false, error: message, retryAfter }, 429);
  res.headers.set("retry-after", String(retryAfter));
  return res;
}

/* Returns a 403 Response when a write arrives from a different site. */
export function rejectCrossOrigin(req) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;

  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return origin === "null" ? forbidden() : null;

  let originHost;
  try { originHost = new URL(origin).host; } catch { return forbidden(); }

  const target = new URL(req.url);
  const forwardedHost = (req.headers.get("x-forwarded-host") || "").split(",")[0].trim();
  const allowed = new Set([target.host, forwardedHost, req.headers.get("host")].filter(Boolean));

  if (allowed.has(originHost)) return null;

  /* Deploy previews: the site is served from *.netlify.app, the request may
     carry the canonical domain as its origin. Same project, so allow it. */
  if (/\.netlify\.app$/i.test(originHost) && /\.netlify\.app$/i.test(target.host)) return null;

  return forbidden();
}

function forbidden() {
  return json({ ok: false, error: "This request came from another site and was refused." }, 403);
}
