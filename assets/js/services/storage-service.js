/* Browser storage: the wishlist, the last known profile and a few preferences.

   Nothing here is proof of anything — the signed-in user comes from
   services/session-service.js (i.e. the server). Never store passwords, tokens
   or payment details in this browser.

   The prefix used to be "haven_demo_", from the days when these keys held fake
   data. Old keys are migrated once, in place, so a returning guest keeps their
   wishlist and dismissed promo bar. */
const PREFIX = "mosphat_";
const LEGACY_PREFIX = "haven_demo_";

try {
  Object.keys(localStorage)
    .filter(key => key.startsWith(LEGACY_PREFIX))
    .forEach(key => {
      const renamed = PREFIX + key.slice(LEGACY_PREFIX.length);
      if (!localStorage.getItem(renamed)) localStorage.setItem(renamed, localStorage.getItem(key));
      localStorage.removeItem(key);
    });
} catch {
  /* Private mode / storage disabled: the site works without any of this. */
}
const read = (key, fallback) => {
  try { const v = localStorage.getItem(PREFIX + key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
};
const write = (key, value) => { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {} };

export const StorageService = {
  getWishlist: () => read("wishlist", []),
  toggleWishlist(id) {
    const list = this.getWishlist();
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    write("wishlist", list);
    return list;
  },
  isWishlisted: id => StorageService.getWishlist().includes(id),
  getProfile: () => read("profile", null),
  saveProfile: p => write("profile", p),
  isLoggedIn: () => read("loggedIn", false),
  setLoggedIn: v => write("loggedIn", Boolean(v)),
  saveSearchPrefs: p => write("searchPrefs", p),
  getDismissedPromo: () => read("dismissedPromo", ""),
  dismissPromo: signature => write("dismissedPromo", String(signature || "")),
  getSearchPrefs: () => read("searchPrefs", {}),
};
