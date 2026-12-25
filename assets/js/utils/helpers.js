export const qs = (s, el = document) => el.querySelector(s);
export const qsa = (s, el = document) => [...el.querySelectorAll(s)];
export const getParam = name => new URLSearchParams(location.search).get(name) || "";
export function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
/* Pages live in /pages/, homepage at root. basePath() makes every
   generated link correct from either place. */
export const basePath = () => location.pathname.includes("/pages/") ? "../" : "./";
export const pageUrl = page => basePath() + "pages/" + page;
export const homeUrl = () => basePath() + "index.html";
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
