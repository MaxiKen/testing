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
    return StorageService.isLoggedIn() && Boolean(StorageService.getProfile()?.email);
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
  async refresh() {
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
    emit();
    return state;
  },

  /* Called by the sign-in / register / profile-edit flows once the server has
     confirmed the account. */
  setUser(user) {
    if (user) rememberProfile(user);
    state = { user: user || null, loaded: true, error: null };
    emit();
  },

  clear() {
    StorageService.setLoggedIn(false);
    StorageService.saveProfile(null);
    state = { user: null, loaded: true, error: null };
    emit();
  },
};
