/* Last known good answers, kept on the device.

   The complaint this answers: on a slow mobile connection the site sat on
   "Loading apartments…" for twenty seconds and then said "could not load".
   Nothing was wrong with the page — the request was simply slower than the
   guest's patience.

   So the list of apartments, the owner's settings and the reviews are written
   to localStorage after every successful read, and painted from there on the
   *next* visit before any request is made. The network then refreshes them in
   the background. Three consequences, all deliberate:

   - A repeat visitor sees the real page immediately, not a skeleton. On a good
     connection the fresh data replaces it within a second or two; on a bad one
     the page is still complete and usable.
   - A failed refresh is not an error the guest has to act on when there is
     something to show: the page keeps the saved content and says so quietly.
   - The cache is only ever a *starting point*. Anything that must be exact
     (prices at checkout, availability, a booking, a payment, the admin panel)
     still comes from the server, and nothing here can grant access to anything.

   Entries are namespaced and versioned, so a deploy that changes the shape of
   the data can never be read as the old shape. */

const PREFIX = "mosphat_cache:";
/* A shape change should bump this, not APP_VERSION, so a cosmetic deploy does not
   throw away everyone's cache. */
const SCHEMA = 1;

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null; /* storage disabled (private mode, embedded browser) */
  }
}

function keyFor(name) {
  return `${PREFIX}${SCHEMA}:${name}`;
}

/* Returns { data, at, age, stale } or null. Never throws. */
export function readCache(name, { maxAge = 7 * 24 * 60 * 60 * 1000 } = {}) {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(keyFor(name));
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || typeof entry !== "object" || !("data" in entry)) return null;
    const at = Number(entry.at) || 0;
    const age = Math.max(0, Date.now() - at);
    if (age > maxAge) return null;
    return { data: entry.data, at, age, stale: age > 60 * 1000 };
  } catch {
    return null;
  }
}

/* Writes the newest good answer. A full quota is not an error worth showing:
   the cache is an optimisation, and it must never break the page holding it. */
export function writeCache(name, data) {
  const store = storage();
  if (!store) return false;
  try {
    const payload = JSON.stringify({ at: Date.now(), data });
    /* A large payload is not worth the quota; the API answer for listings is a
       few KB, so anything past this is a sign something unexpected was passed. */
    if (payload.length > 400 * 1024) return false;
    store.setItem(keyFor(name), payload);
    return true;
  } catch {
    /* Quota exceeded: drop our own oldest entries and give up quietly. */
    try {
      for (const key of Object.keys(store)) {
        if (key.startsWith(PREFIX)) store.removeItem(key);
      }
    } catch { /* nothing else to do */ }
    return false;
  }
}

export function clearCache(name) {
  const store = storage();
  if (!store) return;
  try {
    if (name) store.removeItem(keyFor(name));
    else {
      for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key);
    }
  } catch { /* ignore */ }
}

/* How long ago, in words — "saved 5 minutes ago". Used by the quiet
   "showing saved listings" note. */
export function describeAge(ms) {
  const minutes = Math.round(Math.max(0, ms) / 60000);
  if (minutes < 1) return "just now";
  if (minutes === 1) return "1 minute ago";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours === 1) return "1 hour ago";
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export const CacheService = { readCache, writeCache, clearCache, describeAge };
