import { qsa, pageUrl, todayISO, escapeHtml } from "../utils/helpers.js";
import { LocationService } from "../services/location-service.js";
import { StorageService } from "../services/storage-service.js";
import { toast } from "./notifications.js";
/* Wires every [data-search-form] on the page: dynamic location
   autocomplete + date validation + redirect with query params. */
let outsideClickBound = false;

export function initSearchForms() {
  const suggestions = LocationService.suggestions();
  qsa("[data-search-form]").forEach(form => {
    if (form.dataset.searchWired === "true") return;
    form.dataset.searchWired = "true";
    const locInput = form.querySelector("[name=location]");
    const checkIn = form.querySelector("[name=checkIn]");
    const checkOut = form.querySelector("[name=checkOut]");
    if (checkIn) checkIn.min = todayISO();
    if (checkOut) checkOut.min = todayISO();
    checkIn?.addEventListener("change", () => { if (checkOut) checkOut.min = checkIn.value; });

    if (locInput) {
      const wrap = locInput.closest(".autocomplete") || locInput.parentElement;
      const list = document.createElement("div");
      list.className = "autocomplete-list"; list.setAttribute("role", "listbox");
      wrap.append(list);
      const show = () => {
        const q = locInput.value.trim().toLowerCase();
        const matches = suggestions.filter(s => !q || s.label.toLowerCase().includes(q) || s.sub.toLowerCase().includes(q));
        list.innerHTML = matches.length
          ? matches.map(s => `<button type="button" data-value="${escapeHtml(s.label)}">${escapeHtml(s.label)}<small>${escapeHtml(s.sub)}</small></button>`).join("")
          : `<button type="button" disabled>No matching location yet — try searching all apartments</button>`;
        list.classList.add("open");
        list.querySelectorAll("[data-value]").forEach(b => b.onclick = () => { locInput.value = b.dataset.value; list.classList.remove("open"); });
      };
      locInput.addEventListener("input", show);
      locInput.addEventListener("focus", show);
      if (!outsideClickBound) {
        outsideClickBound = true;
        document.addEventListener("click", e => {
          qsa(".autocomplete-list.open").forEach(list => {
            if (!list.closest(".autocomplete")?.contains(e.target)) list.classList.remove("open");
          });
        });
      }
    }

    form.addEventListener("submit", e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (data.checkIn && data.checkOut && data.checkOut <= data.checkIn) {
        toast("Check-out must be after check-in."); return;
      }
      if ((data.checkIn && !data.checkOut) || (!data.checkIn && data.checkOut)) {
        toast("Please select both check-in and check-out dates, or neither."); return;
      }
      StorageService.saveSearchPrefs(data);
      const params = new URLSearchParams();
      if (data.location) params.set("q", data.location);
      if (data.checkIn) params.set("checkIn", data.checkIn);
      if (data.checkOut) params.set("checkOut", data.checkOut);
      if (data.guests) params.set("guests", data.guests);
      location.href = pageUrl("apartments.html") + (params.toString() ? "?" + params : "");
    });
  });
}
export function searchBarHTML({ compact = false, values = {} } = {}) {
  return `<form class="search-bar ${compact ? "compact" : ""}" data-search-form>
    <div class="field autocomplete">
      <label for="search-location-${compact ? "c" : "h"}">Where</label>
      <input id="search-location-${compact ? "c" : "h"}" name="location" type="text" autocomplete="off"
        placeholder="Mabushi, Abuja" value="${escapeHtml(values.q || "")}">
    </div>
    <div class="field"><label>Check-in</label><input name="checkIn" type="date" value="${values.checkIn || ""}"></div>
    <div class="field"><label>Check-out</label><input name="checkOut" type="date" value="${values.checkOut || ""}"></div>
    <div class="field"><label>Guests</label>
      <select name="guests">${[1,2,3,4,5,6,7,8].map(n =>
        `<option value="${n}" ${String(values.guests || 2) === String(n) ? "selected" : ""}>${n}${n === 8 ? "+" : ""}</option>`).join("")}
      </select></div>
    <button class="btn btn-accent" type="submit">Search</button>
  </form>`;
}
