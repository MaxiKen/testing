import { todayISO, toISO, nightsBetween } from "../utils/helpers.js";
import { MONTH_NAMES, DAY_NAMES } from "../utils/date-utils.js";
import { AvailabilityService } from "../services/availability-service.js";
import { toast } from "./notifications.js";
/* Interactive availability calendar.

   The nights it disables come from AvailabilityService, which reads the server
   (admin blocks + confirmed bookings); see services/availability-service.js.
   onChange({checkIn, checkOut}) fires on every selection. */
export function renderCalendar(el, { apartment, checkIn = "", checkOut = "", onChange }) {
  if (!el) return;
  const now = new Date();
  let view = new Date(now.getFullYear(), now.getMonth(), 1);
  let selIn = checkIn, selOut = checkOut;

  function draw() {
    const year = view.getFullYear(), month = view.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const canPrev = view > new Date(now.getFullYear(), now.getMonth(), 1);
    let cells = DAY_NAMES.map(d => `<div class="calendar-dow">${d}</div>`).join("");
    for (let i = 0; i < firstDow; i++) cells += `<div></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISO(new Date(year, month, d));
      const available = AvailabilityService.isDateAvailable(apartment, iso);
      const isEdge = iso === selIn || iso === selOut;
      const inRange = selIn && selOut && iso > selIn && iso < selOut;
      cells += `<button type="button" class="calendar-day ${isEdge ? "selected" : ""} ${inRange ? "in-range" : ""}"
        data-date="${iso}" ${!available && iso !== selOut ? "disabled" : ""}
        aria-label="${iso}${available ? "" : ", unavailable"}">${d}</button>`;
    }
    el.innerHTML = `<div class="calendar">
      <div class="calendar-head">
        <h3>${MONTH_NAMES[month]} ${year}</h3>
        <div class="calendar-nav">
          <button type="button" data-nav="-1" ${canPrev ? "" : "disabled"} aria-label="Previous month">‹</button>
          <button type="button" data-nav="1" aria-label="Next month">›</button>
        </div>
      </div>
      <div class="calendar-grid">${cells}</div>
      <div class="calendar-legend">
        <span>● Selected</span><span><s>${now.getDate()}</s> Unavailable / past</span>
        <span>Minimum stay: ${apartment.minStay || 1} night(s)</span>
      </div>
      <p class="form-note" style="margin-top:.6rem">Select your check-in and check-out dates.</p>
    </div>`;
    el.querySelectorAll("[data-nav]").forEach(b => b.onclick = () => {
      view = new Date(view.getFullYear(), view.getMonth() + (+b.dataset.nav), 1); draw();
    });
    el.querySelectorAll("[data-date]").forEach(b => b.onclick = () => pick(b.dataset.date));
  }
  function pick(iso) {
    if (iso < todayISO()) return;
    if (!selIn || (selIn && selOut) || iso <= selIn) { selIn = iso; selOut = ""; }
    else {
      const check = AvailabilityService.check(apartment, selIn, iso);
      if (!check.available) { toast(check.reason); selIn = iso; selOut = ""; }
      else selOut = iso;
    }
    draw();
    onChange?.({ checkIn: selIn, checkOut: selOut, nights: selIn && selOut ? nightsBetween(selIn, selOut) : 0 });
  }
  draw();
  return { getSelection: () => ({ checkIn: selIn, checkOut: selOut }) };
}
