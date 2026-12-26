/* Centralised localStorage for DEMO data only.
   Never store passwords or payment details here. */
const PREFIX = "haven_demo_";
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
  getBookings: () => read("bookings", []),
  saveBooking(b) { const all = this.getBookings(); all.unshift(b); write("bookings", all); return b; },
  updateBooking(ref, patch) {
    const all = this.getBookings().map(b => b.reference === ref ? { ...b, ...patch } : b);
    write("bookings", all);
  },
  getRecentlyViewed: () => read("recentlyViewed", []),
  addRecentlyViewed(id) {
    const list = [id, ...this.getRecentlyViewed().filter(x => x !== id)].slice(0, 6);
    write("recentlyViewed", list);
  },
  saveSearchPrefs: p => write("searchPrefs", p),
  getDismissedPromo: () => read("dismissedPromo", ""),
  dismissPromo: signature => write("dismissedPromo", String(signature || "")),
  getSearchPrefs: () => read("searchPrefs", {}),
  resetDemo() {
    Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k));
  }
};
