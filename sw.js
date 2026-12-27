const CACHE_NAME = "mosphat-v21";
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/assets/icons/icon.svg",
  "/assets/icons/icon-192.png",
  "/pages/404.html",
];

const OFFLINE_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>You are offline | Mosphat Luxury Apartment</title>
<style>body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;padding:3rem 1.5rem;text-align:center;color:#1b1b1b;background:#faf7f2}
h1{font-size:1.4rem;margin-bottom:.6rem}p{color:#555;line-height:1.6;max-width:32rem;margin:0 auto 1.4rem}
a{display:inline-block;padding:.8rem 1.4rem;border-radius:999px;background:#1b1b1b;color:#fff;text-decoration:none}</style>
</head><body><h1>You are offline</h1>
<p>This page could not be reached, and it is not stored on this device. Reconnect to the internet and reload to see the latest version.</p>
<a href="/" rel="noopener">Try the home page</a></body></html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  /* No skipWaiting() here on purpose. A new worker installs and then waits; the
     page shows "a new version is ready" and asks the guest to reload. Swapping
     under an open tab (the old behaviour) could throw away a half-filled booking
     form the moment a deploy landed. */
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Network-first for HTML, JS, CSS, and JSON so a deploy is visible immediately.
  const isCodeOrDoc =
    req.mode === "navigate" ||
    /\.(html|js|mjs|css|json)$/i.test(url.pathname) ||
    req.headers.get("accept")?.includes("text/html");

  if (isCodeOrDoc) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          // Only ever serve the cached copy of THIS exact URL — never another
          // page's HTML, which used to show the wrong (stale) page when offline.
          const exact = await caches.match(req, { ignoreSearch: false });
          if (exact) return exact;
          if (req.mode === "navigate") {
            return new Response(OFFLINE_HTML, {
              status: 200,
              headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
            });
          }
          return Response.error();
        })
    );
    return;
  }

  // Cache-first for static images/icons/fonts
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
