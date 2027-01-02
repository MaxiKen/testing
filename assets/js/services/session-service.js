/* Who is signed in — decided by the server, not by localStorage.

   The header used to work out "logged in" from a flag in this browser, so a
   guest with a perfectly good Neon session who opened the site on a new device
   (or after clearing storage) was shown "Log in", and an old flag could keep
   showing a profile that the server no longer recognises. `/api/me` is the
   truth; localStorage is now only a cache for the first few hundred
   milliseconds, plus the name we can paint while the request is in flight.

   Anyone who renders account state subscribes with onChange() and re-paints. */
import { ApiService } from "./api-service.js";
import { StorageService } from "./storage-service.js";
import { friendlyMessage } from "../utils/net.js";

let state = {
  user: null,       /* the server's view: { id, email, name, phone, country, role } */
  loaded: false,    /* has the server answered at least once? */
  error: null,
};

const listeners = new Set();

/* A /api/me answer that is 60 seconds old is still the truth on every page the
   guest navigates to in that minute. Without this, every single navigation paid
   for a session request before the header could settle. Held in sessionStorage
   (not localStorage) so it dies with the tab, and never used to *grant* access —
   only to paint. Any 401 clears it. */
const CACHE_KEY = "mosphat_session";
const CACHE_TTL = 60 * 1000;
let inFlight = null;

function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { user, at } = JSON.parse(raw);
    if (!at || Date.now() - at > CACHE_TTL) return null;
    return { user: user || null, at };
  } catch { return null; }
}

function writeCache(user) {
  try {
    if (!user) sessionStorage.removeItem(CACHE_KEY);
    else sessionStorage.setItem(CACHE_KEY, JSON.stringify({ user, at: Date.now() }));
  } catch { /* storage disabled: just ask the server every time */ }
}

function emit() {
  for (const fn of listeners) {
    try { fn(state); } catch (err) { console.warn(err); }
  }
}

/* A cached name so the header does not say "Log in" for a moment to someone we
   already know. Never used to grant access to anything. */
function cachedName() {
  const profile = StorageService.getProfile();
  return profile?.firstName || profile?.name || "";
}

function rememberProfile(user) {
  const name = String(user?.name || "").trim();
  const [firstName, ...rest] = name.split(/\s+/).filter(Boolean);
  StorageService.saveProfile({
    firstName: firstName || "",
    lastName: rest.join(" "),
    email: user?.email || "",
    phone: user?.phone || "",
    country: user?.country || "Nigeria",
    notificationPreference: user?.notificationPreference || "whatsapp",
    phoneVerified: Boolean(user?.phoneVerified),
    emailVerified: Boolean(user?.emailVerified),
    role: user?.role || "guest",
  });
  StorageService.setLoggedIn(true);
}

export const SessionService = {
  /* Current snapshot. `loaded: false` means "the server has not answered yet". */
  current() {
    return state;
  },

  /* True when we should treat the guest as signed in: server-confirmed, or (in
     the first moments after load) the cached profile. */
  isSignedIn() {
    if (state.loaded) return Boolean(state.user);
    const cached = StorageService.getProfile();
    /* A phone number is the identity now, so an account with no email at all is
       still a perfectly good signed-in guest. */
    return StorageService.isLoggedIn() && Boolean(cached?.email || cached?.phone);
  },

  displayName() {
    if (state.loaded && state.user) {
      return String(state.user.name || "").split(/\s+/)[0] || "Profile";
    }
    return cachedName() || "Log in";
  },

  isAdmin() {
    return Boolean(state.loaded && state.user && state.user.role === "admin");
  },

  onChange(fn) {
    listeners.add(fn);
    try { fn(state); } catch (err) { console.warn(err); }
    return () => listeners.delete(fn);
  },

  /* Ask the server. Bounded by utils/net.js; a failure is not a sign-out — it
     leaves the cached hint in place and says what happened. */
  async refresh({ force = false } = {}) {
    if (!force) {
      const cached = readCache();
      if (cached) {
        state = { user: cached.user, loaded: true, error: null };
        emit();
        return state;
      }
    }
    /* Two things asking at once (the shell and a page script) share one request. */
    if (inFlight) return inFlight;

    inFlight = (async () => {
    try {
      const data = await ApiService.me();
      const user = data?.user || null;
      if (user) rememberProfile(user);
      else { StorageService.setLoggedIn(false); StorageService.saveProfile(null); }
      state = { user, loaded: true, error: null };
    } catch (err) {
      /* 401 is the normal "nobody is signed in" answer. */
      if (err?.status === 401) {
        StorageService.setLoggedIn(false);
        StorageService.saveProfile(null);
        state = { user: null, loaded: true, error: null };
      } else {
        state = { ...state, loaded: true, error: err };
        console.warn("Session check failed:", friendlyMessage(err));
      }
    }
    writeCache(state.user);
    emit();
    return state;
    })();

    try { return await inFlight; } finally { inFlight = null; }
  },

  /* Called by the sign-in / register / profile-edit flows once the server has
     confirmed the account. */
  setUser(user) {
    if (user) rememberProfile(user);
    state = { user: user || null, loaded: true, error: null };
    writeCache(state.user);
    emit();
  },

  clear() {
    StorageService.setLoggedIn(false);
    StorageService.saveProfile(null);
    state = { user: null, loaded: true, error: null };
    writeCache(null);
    emit();
  },
};
