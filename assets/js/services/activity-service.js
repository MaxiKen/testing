/* Recording what guests do, from the pages that know it happened.

   The rule this file exists to enforce: logging must never slow the page down,
   never show an error, and never be the guest's problem. So every event is a
   single fire-and-forget POST with `keepalive` (it survives the navigation that
   usually follows), wrapped in a try/catch that swallows everything.

   Nothing here decides who the user is. The server reads the session cookie and
   fills in the actor; the browser only says what happened. That is why there is
   no email or name in these payloads — except for a newsletter sign-up, where
   the address *is* the event.

   Duplicates: a page that re-renders three times for one action should still
   produce one row, so identical events within two seconds are dropped. */
const DEDUPE_MS = 2000;
const recent = new Map();

function currentPath() {
  return `${location.pathname}${location.search || ""}`.slice(0, 200);
}

/* The admin panel is the owner looking at their own site; logging that would
   bury the guests' activity in the log they asked for. */
function isAdminArea() {
  return location.pathname.startsWith("/pages/admin");
}

function send(payload) {
  try {
    const body = JSON.stringify(payload);
    const options = {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      credentials: "same-origin",
      keepalive: true,
    };
    /* keepalive has a browser limit (64 KB); anything larger is not worth
       losing the page for. Everything here is tiny, but be defensive. */
    if (!navigator.onLine) return;
    fetch("/api/activity", options).catch(() => {});
  } catch { /* never let logging break a page */ }
}

export const ActivityService = {
  log(type, detail = "", meta = {}) {
    if (!type || isAdminArea()) return;
    const key = `${type}|${String(detail).slice(0, 120)}`;
    const now = Date.now();
    if (now - (recent.get(key) || 0) < DEDUPE_MS) return;
    recent.set(key, now);
    if (recent.size > 50) {
      for (const [k, at] of recent) if (now - at > DEDUPE_MS * 10) recent.delete(k);
    }
    send({ type, detail: String(detail).slice(0, 300), path: currentPath(), meta });
  },

  /* Someone opened one apartment. */
  view(apartment) {
    const name = apartment?.name || "an apartment";
    this.log("view", `Viewed ${name}`, {
      apartmentId: apartment?.id || "",
      slug: apartment?.slug || "",
      price: apartment?.pricePerNight ?? null,
    });
  },

  /* A search, with the filters that were on at the time. */
  search(term, filters = {}) {
    const trimmed = String(term || "").trim();
    const active = Object.entries(filters)
      .filter(([, value]) => value !== "" && value != null && value !== false && !(Array.isArray(value) && !value.length))
      .map(([key, value]) => `${key}=${Array.isArray(value) ? value.join("|") : value}`);
    const detail = trimmed
      ? `Searched “${trimmed}”${active.length ? ` · ${active.join(" · ")}` : ""}`
      : `Filtered${active.length ? ` · ${active.join(" · ")}` : ""}`;
    this.log("search", detail, { term: trimmed, filters });
  },

  login(email) {
    this.log("login", `Signed in${email ? ` as ${email}` : ""}`, { email: email || "" });
  },

  signup(email) {
    this.log("signup", `Created an account${email ? ` · ${email}` : ""}`, { email: email || "" });
  },

  logout() {
    this.log("logout", "Signed out");
  },
};
