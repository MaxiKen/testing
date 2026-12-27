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
/* "Today" is always today in Abuja, whatever time zone the guest's device is
   set to — the same day the server uses when it checks availability, so a guest
   in London cannot land on yesterday's calendar. */
export const todayISO = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = type => parts.find(p => p.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
export function toISO(d) {
  const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}
export function addDaysISO(iso, days) {
  const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + days); return toISO(d);
}
export const nightsBetween = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000);
