export const qs = (s, el = document) => el.querySelector(s);
export const qsa = (s, el = document) => [...el.querySelectorAll(s)];
export const getParam = name => new URLSearchParams(location.search).get(name) || "";
export function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
/* Use root-relative URLs so links work reliably from every page and clean URL path. */
export const basePath = () => "/";
export const pageUrl = page => "/pages/" + page.replace(/^\/+/, "");
export const homeUrl = () => "/";
export const assetUrl = path => /^(https?:\/\/|\/|data:)/.test(path) ? path : basePath() + path.replace(/^\.\//, "");
export const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const todayISO = () => toISO(new Date());
export function toISO(d) {
  const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}
export function addDaysISO(iso, days) {
  const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + days); return toISO(d);
}
export const nightsBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);

/* Aborted automatically when the in-app router moves to another page, so page
   scripts can add document listeners without leaking them. */
export function pageSignal() {
  return (typeof window !== "undefined" && window.MOSPHAT_NAV?.signal) || undefined;
}
