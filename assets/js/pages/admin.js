import { qs, qsa, escapeHtml, pageUrl } from "../utils/helpers.js";
import { ApiService } from "../services/api-service.js";
import { SessionService } from "../services/session-service.js";
import { toast } from "../components/notifications.js";
import { confirmModal } from "../components/modal.js";
import { formatDateTime } from "../utils/formatters.js";
import { friendlyMessage } from "../utils/net.js";

const gateEl = qs("#admin-gate");
const appEl = qs("#admin-app");
const APT_PAGE_SIZE = 6;

let state = {
  stats: null,
  apartments: [],
  bookings: [],
  reviews: [],
  users: [],
  settings: {},
  aptPage: 1,
  /* Activity log: filtered and paginated on the server, because a year of
     events must never travel to the browser to be filtered there. */
  logs: { rows: [], total: 0, offset: 0, limit: 50, type: "all", q: "", from: "", to: "", loaded: false, loading: false },
};

function fmtMoney(n) {
  return "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 });
}

function fmtDate(d) {
  return d ? String(d).slice(0, 10) : "—";
}

function deriveLocations() {
  const set = new Set();
  state.apartments.forEach(a => {
    const loc = String(a.location || "").trim();
    if (loc) set.add(loc);
  });
  return [...set].sort();
}

function switchTab(name) {
  qsa(".admin-tab").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === name));
  qsa(".admin-panel").forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
  if (name === "apartments") initAptMapPicker();
  if (name === "schedule") renderSchedule();
  if (name === "logs" && !state.logs.loaded) loadLogs();
}

function renderAnalytics() {
  const t = state.stats?.totals || {};
  const kpis = [
    { label: "Total Revenue", value: fmtMoney(t.total_revenue), sub: `Avg ${fmtMoney(t.avg_booking_value)} / booking` },
    { label: "Total Bookings", value: String(t.total_bookings || 0), sub: `${t.confirmed_bookings || 0} confirmed · ${t.pending_bookings || 0} pending` },
    { label: "Apartments", value: String(state.apartments.length), sub: "Shown on the website" },
    { label: "Locations", value: String(deriveLocations().length), sub: "From your apartments" },
    { label: "Registered Users", value: String(state.users.length), sub: "Guests & admins" },
    { label: "Reviews", value: String(state.reviews.length), sub: "From your guests" },
  ];

  qs("#kpi-grid").innerHTML = kpis.map(k => `
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(k.label)}</div>
      <div class="kpi-value">${escapeHtml(k.value)}</div>
      <div class="kpi-sub">${escapeHtml(k.sub)}</div>
    </div>
  `).join("");

  const monthly = state.stats?.monthly || [];
  const chartEl = qs("#monthly-chart");
  if (!monthly.length) {
    chartEl.innerHTML = `<p class="small">No booking revenue recorded yet.</p>`;
  } else {
    const maxRev = Math.max(...monthly.map(m => Number(m.revenue || 0)), 1);
    chartEl.innerHTML = `<div class="bar-chart">${monthly.map(m => {
      const pct = Math.max(4, Math.round((Number(m.revenue || 0) / maxRev) * 100));
      return `<div class="bar-col">
        <div class="bar-value">${escapeHtml(fmtMoney(m.revenue))}</div>
        <div class="bar-fill" style="height:${pct}%" title="${escapeHtml(m.month)}: ${escapeHtml(fmtMoney(m.revenue))}"></div>
        <div class="bar-label">${escapeHtml(m.month)}<br><small>${m.bookings} bkgs</small></div>
      </div>`;
    }).join("")}</div>`;
  }

  const totalB = Math.max(Number(t.total_bookings || 0), 1);
  const statuses = [
    ["confirmed", "Confirmed", t.confirmed_bookings || 0],
    ["pending", "Pending", t.pending_bookings || 0],
    ["checked_in", "Checked in", t.checked_in_bookings || 0],
    ["completed", "Completed", t.completed_bookings || 0],
    ["cancelled", "Cancelled", t.cancelled_bookings || 0],
  ];
  qs("#status-breakdown").innerHTML = statuses.map(([key, label, count]) => {
    const pct = Math.round((count / totalB) * 100);
    return `<div class="status-row">
      <span>${escapeHtml(label)}</span>
      <div class="status-track"><div class="status-fill ${key}" style="width:${pct}%"></div></div>
      <strong>${count}</strong>
    </div>`;
  }).join("");

  const top = state.stats?.topApartments || [];
  qs("#top-apartments-wrap").innerHTML = top.length
    ? `<table class="admin-table"><thead><tr><th>Apartment</th><th>Bookings</th><th>Revenue</th></tr></thead><tbody>
        ${top.map(a => `<tr><td>${escapeHtml(a.title)}</td><td>${a.bookings}</td><td><strong>${escapeHtml(fmtMoney(a.revenue))}</strong></td></tr>`).join("")}
      </tbody></table>`
    : `<p class="small">No apartment booking data yet.</p>`;
}

function renderAptPreviews() {
  const grid = qs("#apt-image-previews");
  const area = qs("#apt-images");
  if (!grid || !area) return;
  const urls = area.value.split(/\n+/).map(s => s.trim()).filter(Boolean);
  grid.innerHTML = urls.map((src, i) => `
    <div class="apt-preview-item">
      <img src="${escapeHtml(src)}" alt="Apartment photo ${i + 1}" onerror="this.remove();this.parentNode.appendChild(Object.assign(document.createElement('span'),{textContent:'Stored file'}))">
      <button type="button" class="apt-preview-remove" data-rm-img="${i}" aria-label="Remove photo">&times;</button>
    </div>
  `).join("");
  qsa("[data-rm-img]", grid).forEach(btn => btn.onclick = () => {
    const idx = Number(btn.dataset.rmImg);
    urls.splice(idx, 1);
    area.value = urls.join("\n");
    renderAptPreviews();
  });
}

/* Newsletter list — read-only here so the owner can copy addresses out. */
async function renderNewsletter() {
  const list = qs("#newsletter-list");
  const count = qs("#newsletter-count");
  if (!list) return;
  try {
    const { subscribers = [] } = await ApiService.listNewsletter();
    if (count) count.textContent = String(subscribers.length);
    list.innerHTML = subscribers.length
      ? `<table class="admin-table"><thead><tr><th>Email</th><th>Joined</th><th></th></tr></thead><tbody>
          ${subscribers.map(s => `<tr>
            <td>${escapeHtml(s.email)}</td>
            <td class="small">${escapeHtml(formatDateTime(s.created_at))}</td>
            <td><button class="btn btn-outline btn-sm" data-del-newsletter="${escapeHtml(s.email)}">Remove</button></td>
          </tr>`).join("")}
        </tbody></table>`
      : `<p class="small">No subscribers yet.</p>`;
  } catch {
    if (count) count.textContent = "0";
    list.innerHTML = `<p class="small">Could not load subscribers.</p>`;
  }
}

/* The review form picks an apartment by name — never by pasting an internal id. */
function renderReviewApartmentOptions() {
  const select = qs("#rev-apt");
  if (!select) return;
  const current = select.value;
  const options = state.apartments.map(a => {
    const where = a.location || a.data?.city || "";
    return `<option value="${escapeHtml(a.id)}">${escapeHtml(a.title)}${where ? ` — ${escapeHtml(where)}` : ""}</option>`;
  }).join("");
  select.innerHTML = `<option value="">General review (not tied to an apartment)</option>${options}`;
  if (current && select.querySelector(`option[value="${current.replace(/"/g, '\\"')}"]`)) select.value = current;
}

function renderApartments() {
  const wrap = qs("#apartments-table-wrap");
  const pagEl = qs("#apt-pagination");
  const q = (qs("#apt-search")?.value || "").trim().toLowerCase();

  const filtered = state.apartments.filter(a => {
    if (!q) return true;
    return [a.title, a.location, a.data?.city].some(v => String(v || "").toLowerCase().includes(q));
  });

  if (!filtered.length) {
    wrap.innerHTML = `<p class="small">No apartments found.</p>`;
    pagEl.innerHTML = "";
    return;
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / APT_PAGE_SIZE));
  state.aptPage = Math.min(Math.max(1, state.aptPage), totalPages);
  const start = (state.aptPage - 1) * APT_PAGE_SIZE;
  const pageItems = filtered.slice(start, start + APT_PAGE_SIZE);

  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Title</th><th>Location</th><th>Price/Night</th><th>Beds/Baths</th><th>Media</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>
      ${pageItems.map(a => {
        const imgs = Array.isArray(a.data?.images) ? a.data.images.length : 0;
        const vids = Array.isArray(a.data?.videos) ? a.data.videos.length : 0;
        const avail = a.data?.available !== false;
        return `<tr>
          <td><strong>${escapeHtml(a.title)}</strong>${a.data?.featured ? ` <span class="admin-status-pill admin">Featured</span>` : ""}</td>
          <td>${escapeHtml(a.location || "—")}</td>
          <td>${a.price_per_night != null ? escapeHtml(fmtMoney(a.price_per_night)) : "—"}</td>
          <td>${a.bedrooms ?? "—"} / ${a.bathrooms ?? "—"} (${a.max_guests ?? "—"}g)</td>
          <td>${imgs} photo(s) · ${vids} video(s)</td>
          <td><span class="admin-status-pill ${avail ? "confirmed" : "cancelled"}">${avail ? "Available" : "Hidden"}</span></td>
          <td style="white-space:nowrap">
            <button class="btn btn-outline btn-sm" data-avail-apt="${escapeHtml(a.id)}" type="button">Availability</button>
            <button class="btn btn-outline btn-sm" data-edit-apt="${escapeHtml(a.id)}" type="button">Edit</button>
            <button class="btn btn-outline btn-sm" data-del-apt="${escapeHtml(a.id)}" type="button">Delete</button>
          </td>
        </tr>`;
      }).join("")}
    </tbody>
  </table>`;

  pagEl.innerHTML = `
    <span class="small" style="margin-right:auto">Showing ${start + 1}–${Math.min(start + APT_PAGE_SIZE, filtered.length)} of ${filtered.length}</span>
    <button class="btn btn-outline btn-sm" type="button" id="apt-prev" ${state.aptPage <= 1 ? "disabled" : ""}>Previous</button>
    <span class="small">Page ${state.aptPage} / ${totalPages}</span>
    <button class="btn btn-outline btn-sm" type="button" id="apt-next" ${state.aptPage >= totalPages ? "disabled" : ""}>Next</button>
  `;
  qs("#apt-prev").onclick = () => { state.aptPage--; renderApartments(); };
  qs("#apt-next").onclick = () => { state.aptPage++; renderApartments(); };

  qsa("[data-edit-apt]", wrap).forEach(btn => btn.onclick = () => {
    const a = state.apartments.find(x => x.id === btn.dataset.editApt);
    if (!a) return;
    const d = a.data || {};
    qs("#apt-id").value = a.id;
    qs("#apt-title").value = a.title || "";
    qs("#apt-location").value = a.location || "";
    qs("#apt-city").value = d.city || "Abuja";
    qs("#apt-price").value = a.price_per_night ?? "";
    qs("#apt-cleaning").value = d.cleaningFee ?? "";
    qs("#apt-deposit").value = d.deposit ?? "";
    qs("#apt-discount").value = d.discountPercent ?? "";
    qs("#apt-bedrooms").value = a.bedrooms ?? "";
    qs("#apt-bathrooms").value = a.bathrooms ?? "";
    qs("#apt-guests").value = a.max_guests ?? "";
    qs("#apt-featured").checked = Boolean(d.featured);
    qs("#apt-available").checked = d.available !== false;
    qs("#apt-desc").value = d.description || "";
    qs("#apt-highlights").value = Array.isArray(d.highlights) ? d.highlights.join(", ") : "";
    qs("#apt-amenities").value = Array.isArray(d.amenities) ? d.amenities.join(", ") : "";
    qs("#apt-images").value = Array.isArray(d.images)
      ? d.images.map(i => (typeof i === "string" ? i : i.src)).filter(Boolean).join("\n")
      : "";
    qs("#apt-videos").value = Array.isArray(d.videos)
      ? d.videos.map(v => (typeof v === "string" ? v : v.src)).filter(Boolean).join("\n")
      : "";
    qs("#apt-blocked-dates").value = Array.isArray(d.blockedDates) ? d.blockedDates.join("\n") : "";
    if (d.lat != null && d.lng != null && d.lat !== "" && d.lng !== "") {
      setAptMapPin(Number(d.lat), Number(d.lng));
    } else {
      clearAptMapPin();
    }
    renderAptPreviews();
    qs("#apt-form-title").textContent = "Edit Apartment";
    qs("#apt-title").focus();
  });

  qsa("[data-avail-apt]", wrap).forEach(btn => btn.onclick = () => {
    const a = state.apartments.find(x => x.id === btn.dataset.availApt);
    if (a) openAvailModal(a);
  });

  qsa("[data-del-apt]", wrap).forEach(btn => btn.onclick = async () => {
    if (!(await confirmModal({ title: "Delete apartment?", message: "This apartment will be permanently removed.", confirmText: "Delete" }))) return;
    try { await ApiService.deleteApartment(btn.dataset.delApt); toast("Apartment deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

function expandBlockedDates(entries) {
  const set = new Set();
  for (const raw of Array.isArray(entries) ? entries : []) {
    const s = String(raw || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) { set.add(s); continue; }
    const m = s.match(/^(\d{4}-\d{2}-\d{2})\s*[:–-]\s*(\d{4}-\d{2}-\d{2})$/);
    if (!m) continue;
    const d = new Date(m[1] + "T12:00:00Z");
    const end = new Date(m[2] + "T12:00:00Z");
    while (d <= end) { set.add(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  }
  return set;
}

function getOnlineBookedDates(aptId) {
  const set = new Set();
  for (const b of state.bookings || []) {
    if (b.apartment_id !== aptId) continue;
    if (!["confirmed", "checked_in"].includes(b.status)) continue;
    const ci = String(b.check_in || "").slice(0, 10);
    const co = String(b.check_out || "").slice(0, 10);
    if (!ci || !co) continue;
    const d = new Date(ci + "T12:00:00Z");
    const end = new Date(co + "T12:00:00Z");
    while (d < end) { set.add(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  }
  return set;
}

let availState = { apt: null, month: new Date().getMonth(), year: new Date().getFullYear(), blocked: new Set(), booked: new Set() };

function renderAvailCalendar() {
  const { year, month, blocked, booked } = availState;
  const label = new Date(year, month, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
  qs("#avail-month-label").textContent = label;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let html = "";
  for (let i = 0; i < firstDay; i++) html += `<span class="avail-day empty"></span>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const isBooked = booked.has(iso);
    const isBlocked = blocked.has(iso);
    const cls = isBooked ? "booked" : (isBlocked ? "blocked" : "");
    html += `<button type="button" class="avail-day ${cls}" data-iso="${iso}" ${isBooked ? 'disabled title="Booked online"' : `title="Click to toggle unavailable"`}>${day}</button>`;
  }
  const grid = qs("#avail-grid");
  grid.innerHTML = html;
  qsa(".avail-day[data-iso]:not(:disabled)", grid).forEach(el => {
    el.onclick = () => {
      const iso = el.dataset.iso;
      if (blocked.has(iso)) blocked.delete(iso); else blocked.add(iso);
      el.classList.toggle("blocked", blocked.has(iso));
    };
  });
}

function openAvailModal(apt) {
  const now = new Date();
  availState = {
    apt,
    month: now.getMonth(),
    year: now.getFullYear(),
    blocked: expandBlockedDates(apt.data?.blockedDates),
    booked: getOnlineBookedDates(apt.id),
  };
  qs("#avail-modal-title").textContent = `Availability — ${apt.title}`;
  qs("#avail-modal").hidden = false;
  renderAvailCalendar();

  qs("#avail-close").onclick = () => { qs("#avail-modal").hidden = true; };
  qs("#avail-prev").onclick = () => {
    availState.month--;
    if (availState.month < 0) { availState.month = 11; availState.year--; }
    renderAvailCalendar();
  };
  qs("#avail-next").onclick = () => {
    availState.month++;
    if (availState.month > 11) { availState.month = 0; availState.year++; }
    renderAvailCalendar();
  };
  qs("#avail-clear").onclick = () => { availState.blocked.clear(); renderAvailCalendar(); };
  qs("#avail-save").onclick = async () => {
    const saveBtn = qs("#avail-save");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving…";
    try {
      const sorted = [...availState.blocked].sort();
      const updated = {
        ...apt,
        data: { ...(apt.data || {}), blockedDates: sorted },
      };
      await ApiService.saveApartment(updated);
      toast(`Saved ${sorted.length} blocked date(s) for ${apt.title}.`);
      qs("#avail-modal").hidden = true;
      await loadAllData();
    } catch (err) {
      toast(err.message || "Could not save availability.");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save availability";
    }
  };
}

/* ---- Schedule calendar tab ---------------------------------------------
   One month across every apartment. A day takes the colour of its busiest
   status (booked > admin blocked > available); clicking a day lists, per
   apartment, what the admin set offline and what guests booked online. */

let scheduleState = {
  month: new Date().getMonth(),
  year: new Date().getFullYear(),
  selected: null,
};

function todayLocalISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

/* The same nights the server's availability endpoint treats as taken:
   confirmed / checked-in, plus an unexpired pending hold. */
function bookingTakesNights(b) {
  if (!b || b.status === "cancelled") return false;
  if (b.status === "pending") {
    return Boolean(b.expires_at && new Date(b.expires_at).getTime() > Date.now());
  }
  return ["confirmed", "checked_in", "completed"].includes(b.status);
}

function bookingsOnDate(iso) {
  return (state.bookings || []).filter(b => {
    if (!bookingTakesNights(b)) return false;
    const ci = String(b.check_in || "").slice(0, 10);
    const co = String(b.check_out || "").slice(0, 10);
    return Boolean(ci && co) && iso >= ci && iso < co;
  });
}

function apartmentStatusOnDate(apt, iso, dayBookings) {
  const mine = dayBookings.filter(b => b.apartment_id === apt.id);
  if (mine.length) return { key: "booked", bookings: mine, blocked: false };
  const blocked = expandBlockedDates(apt.data?.blockedDates).has(iso);
  return { key: blocked ? "blocked" : "available", bookings: [], blocked };
}

function daySchedule(iso) {
  const dayBookings = bookingsOnDate(iso);
  const rows = (state.apartments || []).map(apt => ({
    apt,
    ...apartmentStatusOnDate(apt, iso, dayBookings),
  }));
  return {
    rows,
    bookings: dayBookings,
    counts: {
      booked: rows.filter(r => r.key === "booked").length,
      blocked: rows.filter(r => r.key === "blocked").length,
      available: rows.filter(r => r.key === "available").length,
    },
  };
}

const SCHED_STATUS_LABEL = { booked: "Booked online", blocked: "Admin blocked", available: "Available" };

function renderScheduleCalendar() {
  const grid = qs("#sched-grid");
  if (!grid) return;
  const { year, month, selected } = scheduleState;
  qs("#sched-month-label").textContent = new Date(year, month, 1)
    .toLocaleString("en-US", { month: "long", year: "numeric" });

  const todayIso = todayLocalISO();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let html = "";
  for (let i = 0; i < firstDay; i++) html += `<span class="avail-day sched-day empty"></span>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const { counts } = daySchedule(iso);
    const dayState = counts.booked ? "booked" : counts.blocked ? "blocked" : "available";
    const cls = ["avail-day", "sched-day", dayState];
    if (iso === selected) cls.push("selected");
    if (iso === todayIso) cls.push("today");
    const label = `${iso}: ${counts.booked} booked, ${counts.blocked} admin blocked, ${counts.available} available`;
    html += `<button type="button" class="${cls.join(" ")}" data-iso="${iso}" aria-pressed="${iso === selected}" aria-label="${escapeHtml(label)}">${day}</button>`;
  }
  grid.innerHTML = html;

  qsa(".avail-day[data-iso]", grid).forEach(el => {
    el.onclick = () => {
      scheduleState.selected = el.dataset.iso;
      qsa(".avail-day.sched-day", grid).forEach(d => {
        const on = d.dataset.iso === scheduleState.selected;
        d.classList.toggle("selected", on);
        d.setAttribute("aria-pressed", on ? "true" : "false");
      });
      renderScheduleDay();
    };
  });
}

function renderScheduleDay() {
  const titleEl = qs("#sched-day-title");
  const summaryEl = qs("#sched-day-summary");
  const listEl = qs("#sched-day-list");
  if (!titleEl || !summaryEl || !listEl) return;
  const iso = scheduleState.selected;
  if (!iso) {
    titleEl.textContent = "Select a date";
    summaryEl.innerHTML = "";
    listEl.innerHTML = `<p class="sched-day-empty small">Pick a day on the calendar to see every apartment's availability status and bookings for it.</p>`;
    return;
  }

  titleEl.textContent = new Date(iso + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });

  const { rows, counts, bookings } = daySchedule(iso);
  summaryEl.innerHTML = ["booked", "blocked", "available"].map(k =>
    `<span class="sched-chip ${k}">${counts[k]} ${SCHED_STATUS_LABEL[k].toLowerCase()}</span>`
  ).join("");

  let html = "";
  if (!rows.length) {
    html += `<p class="sched-day-empty small">No apartments yet. Add one in the Apartments tab.</p>`;
  } else {
    html += rows.map(r => {
      const meta = r.key === "booked"
        ? r.bookings.map(b => `${escapeHtml(b.reference || "booking")} · ${escapeHtml(b.guest_name || "guest")}`).join(", ")
        : r.key === "blocked"
          ? "Blocked offline in this apartment's availability"
          : "Open for booking";
      return `<div class="sched-day-row">
        <div class="sched-day-name">${escapeHtml(r.apt.title || r.apt.id)}<span class="sched-day-meta">${escapeHtml(meta)}</span></div>
        <span class="sched-day-status ${r.key}">${SCHED_STATUS_LABEL[r.key]}</span>
      </div>`;
    }).join("");
  }

  const arrivals = bookings.filter(b => String(b.check_in || "").slice(0, 10) === iso);
  const departures = bookings.filter(b => String(b.check_out || "").slice(0, 10) === iso);
  if (arrivals.length || departures.length) {
    const fmt = b => `${escapeHtml(b.reference || "booking")} — ${escapeHtml(b.guest_name || "guest")} (${escapeHtml(b.apartment_id)})`;
    html += `<div class="sched-day-row" style="border-top:1px dashed var(--color-border)">
      <div class="sched-day-name">Arrivals &amp; departures<span class="sched-day-meta">
        ${[
          arrivals.length ? `Arrivals: ${arrivals.map(fmt).join("; ")}` : "",
          departures.length ? `Departures: ${departures.map(fmt).join("; ")}` : "",
        ].filter(Boolean).join(" · ")}
      </span></div>
    </div>`;
  }

  listEl.innerHTML = html;
}

function renderSchedule() {
  /* Land on today's date rather than an empty panel. */
  if (!scheduleState.selected) {
    const now = new Date();
    if (now.getFullYear() === scheduleState.year && now.getMonth() === scheduleState.month) {
      scheduleState.selected = todayLocalISO();
    }
  }
  renderScheduleCalendar();
  renderScheduleDay();
}

function renderBookings() {
  const wrap = qs("#bookings-table-wrap");
  const q = (qs("#booking-search")?.value || "").trim().toLowerCase();
  const statusFilter = qs("#booking-status-filter")?.value || "all";

  const filtered = state.bookings.filter(b => {
    if (statusFilter !== "all" && b.status !== statusFilter) return false;
    if (!q) return true;
    return [b.reference, b.guest_name, b.guest_email, b.apartment_id]
      .some(v => String(v || "").toLowerCase().includes(q));
  });

  if (!filtered.length) { wrap.innerHTML = `<p class="small">No bookings match your filter.</p>`; return; }
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Ref</th><th>Guest</th><th>Apartment</th><th>Dates</th><th>Total</th><th>Booked</th><th>Payment Date &amp; Time</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>
      ${filtered.map(b => `<tr>
        <td><strong>${escapeHtml(b.reference)}</strong>${b.paystack_ref ? `<br><small>${escapeHtml(b.paystack_ref)}</small>` : ""}</td>
        <td>${escapeHtml(b.guest_name)}<br><small>${escapeHtml(b.guest_email)}</small></td>
        <td>${escapeHtml(b.apartment_id)}</td>
        <td>${escapeHtml(fmtDate(b.check_in))} → ${escapeHtml(fmtDate(b.check_out))}</td>
        <td>${b.total_amount != null ? escapeHtml(fmtMoney(b.total_amount)) : "—"}</td>
        <td>${escapeHtml(formatDateTime(b.created_at))}</td>
        <td>${b.paid_at
          ? `<strong>${escapeHtml(formatDateTime(b.paid_at))}</strong>`
          : ["confirmed", "checked_in", "completed"].includes(b.status)
            ? `<small>Paid — time not recorded</small>`
            : `<small>Not paid yet</small>`}</td>
        <td>
          <select data-booking-status="${escapeHtml(b.id)}">
            ${["pending", "confirmed", "checked_in", "completed", "cancelled"].map(s =>
              `<option value="${s}" ${b.status === s ? "selected" : ""}>${s.replace("_", " ")}</option>`
            ).join("")}
          </select>
        </td>
        <td><button class="btn btn-outline btn-sm" data-del-booking="${escapeHtml(b.id)}" type="button">Delete</button></td>
      </tr>`).join("")}
    </tbody>
  </table>`;

  qsa("[data-booking-status]", wrap).forEach(sel => sel.onchange = async () => {
    try { await ApiService.updateBookingStatus(sel.dataset.bookingStatus, sel.value); toast("Booking updated."); await loadAllData(); }
    catch (err) { toast(err.message || "Update failed."); }
  });

  qsa("[data-del-booking]", wrap).forEach(btn => btn.onclick = async () => {
    if (!(await confirmModal({ title: "Delete booking?", message: "This booking record will be permanently removed.", confirmText: "Delete" }))) return;
    try { await ApiService.deleteBooking(btn.dataset.delBooking); toast("Booking deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

function renderReviews() {
  const wrap = qs("#reviews-table-wrap");
  if (!state.reviews.length) { wrap.innerHTML = `<p class="small">No reviews yet.</p>`; return; }
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Author</th><th>Rating</th><th>Apartment</th><th>Comment</th><th>Actions</th></tr></thead>
    <tbody>
      ${state.reviews.map(r => `<tr>
        <td><strong>${escapeHtml(r.author_name)}</strong></td>
        <td>${"★".repeat(Number(r.rating || 5))}</td>
        <td>${escapeHtml(r.apartment_id || "General")}</td>
        <td>${escapeHtml(r.comment)}</td>
        <td><button class="btn btn-outline btn-sm" data-del-rev="${escapeHtml(r.id)}" type="button">Delete</button></td>
      </tr>`).join("")}
    </tbody>
  </table>`;

  qsa("[data-del-rev]", wrap).forEach(btn => btn.onclick = async () => {
    if (!(await confirmModal({ title: "Delete review?", message: "This review will be permanently removed.", confirmText: "Delete" }))) return;
    try { await ApiService.deleteReview(btn.dataset.delRev); toast("Review deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

function renderUsers() {
  const wrap = qs("#users-table-wrap");
  if (!state.users.length) { wrap.innerHTML = `<p class="small">No users yet.</p>`; return; }
  /* The phone number is the account now; the email is an optional receipts
     address, so it prints as "—" when a guest never added one. */
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Name</th><th>Phone (sign-in)</th><th>Email (receipts)</th><th>Role</th><th>Joined</th><th>Actions</th></tr></thead>
    <tbody>
      ${state.users.map(u => `<tr>
        <td>${escapeHtml(u.full_name || "—")}</td>
        <td>${escapeHtml(u.phone || "—")}</td>
        <td>${escapeHtml(u.email || "—")}</td>
        <td>
          <select data-user-role="${escapeHtml(u.user_id)}">
            <option value="guest" ${u.role === "guest" ? "selected" : ""}>Guest</option>
            <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin</option>
          </select>
        </td>
        <td>${escapeHtml(fmtDate(u.created_at))}</td>
        <td><button class="btn btn-outline btn-sm" data-del-user="${escapeHtml(u.user_id)}" type="button">Delete</button></td>
      </tr>`).join("")}
    </tbody>
  </table>`;

  qsa("[data-user-role]", wrap).forEach(sel => sel.onchange = async () => {
    try { await ApiService.updateUser({ userId: sel.dataset.userRole, role: sel.value }); toast("User role updated."); await loadAllData(); }
    catch (err) { toast(err.message || "Update failed."); }
  });

  qsa("[data-del-user]", wrap).forEach(btn => btn.onclick = async () => {
    if (!(await confirmModal({ title: "Delete user?", message: "This user account will be permanently removed.", confirmText: "Delete" }))) return;
    try { await ApiService.deleteUser(btn.dataset.delUser); toast("User deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

/* ---------- Activity log ----------

   Four columns, as asked for: date and time, user, activity type, activity or
   interest. Times are shown in Abuja time so the owner reads the same clock
   they were working by, whichever device they open the panel on. */

const LOG_TYPES = {
  login: "Login",
  logout: "Logout",
  signup: "Sign-up",
  view: "Apartment viewed",
  search: "Search",
  booking: "Booking created",
  payment: "Payment",
  cancel: "Booking cancelled",
  newsletter: "Newsletter sign-up",
  enquiry: "Contact message",
  whatsapp: "WhatsApp message",
  otp: "Verification code",
};

function logTime(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function logTypeOptions(types) {
  const select = qs("#log-type-filter");
  if (!select || select.dataset.ready === "true") return;
  const labels = types || LOG_TYPES;
  select.innerHTML = `<option value="all">All activity</option>` +
    Object.entries(labels).map(([key, label]) =>
      `<option value="${escapeHtml(key)}">${escapeHtml(label)}</option>`).join("");
  select.dataset.ready = "true";
}

/* The server sends a label with every row; the local table is the fallback, so a
   renamed type never shows up as a bare key like "newsletter". */
function typeLabelOf(row) {
  return row.typeLabel || LOG_TYPES[row.type] || row.type;
}

function logQuery() {
  const logs = state.logs;
  return { type: logs.type, q: logs.q, from: logs.from, to: logs.to, limit: logs.limit, offset: logs.offset };
}

async function loadLogs({ keepOffset = false } = {}) {
  const wrap = qs("#logs-table-wrap");
  if (!wrap || state.logs.loading) return;
  if (!keepOffset) state.logs.offset = 0;
  state.logs.loading = true;
  wrap.innerHTML = `<p class="small">Loading activity…</p>`;

  try {
    const res = await ApiService.listActivity(logQuery());
    state.logs.rows = res.rows || [];
    state.logs.total = Number(res.total || 0);
    state.logs.summary = res.summary || {};
    state.logs.loaded = true;
    logTypeOptions(res.types);
    renderLogs();
  } catch (err) {
    /* "Request failed (502)" is not something anyone can act on: say what
       happened in words, and keep the retry. */
    wrap.innerHTML = `<div class="empty-state">
      <h3>We could not load the activity log</h3>
      <p>${escapeHtml(friendlyMessage(err, "The activity log could not be read."))}</p>
      <button class="btn btn-outline btn-sm" type="button" data-log-retry>Try again</button>
    </div>`;
    qs("[data-log-retry]")?.addEventListener("click", () => loadLogs());
  } finally {
    state.logs.loading = false;
  }
}

function renderLogs() {
  const logs = state.logs;
  const wrap = qs("#logs-table-wrap");
  const summary = qs("#log-summary");
  const pager = qs("#logs-pager");
  if (!wrap) return;

  const counts = logs.summary || {};
  if (summary) {
    summary.innerHTML = [
      { label: "Entries", value: logs.total },
      { label: "Sign-ins", value: counts.logins || 0 },
      { label: "Searches", value: counts.searches || 0 },
      { label: "Apartment views", value: counts.views || 0 },
      { label: "Payments", value: counts.payments || 0 },
    ].map(k => `<div class="kpi-card">
      <div class="kpi-label">${escapeHtml(k.label)}</div>
      <div class="kpi-value">${Number(k.value || 0).toLocaleString("en-NG")}</div>
    </div>`).join("");
  }

  if (!logs.rows.length) {
    wrap.innerHTML = `<div class="empty-state"><h3>No activity yet</h3>
      <p>Sign-ins, searches, apartment views, bookings and payments appear here as guests visit the site.</p></div>`;
    if (pager) pager.innerHTML = "";
    return;
  }

  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Date &amp; time</th><th>User</th><th>Activity type</th><th>Activity or interest</th></tr></thead>
    <tbody>
      ${logs.rows.map(row => {
        const who = row.actor?.email || row.actor?.name
          ? `<strong>${escapeHtml(row.actor.name || row.actor.email)}</strong>${row.actor.name && row.actor.email ? `<br><span class="small">${escapeHtml(row.actor.email)}</span>` : ""}`
          : `<span class="small muted">Guest (not signed in)</span>`;
        const path = row.path ? `<br><span class="small muted">${escapeHtml(row.path)}</span>` : "";
        return `<tr>
          <td style="white-space:nowrap">${escapeHtml(logTime(row.createdAt))}</td>
          <td>${who}</td>
          <td><span class="badge">${escapeHtml(typeLabelOf(row))}</span></td>
          <td>${escapeHtml(row.detail || "—")}${path}</td>
        </tr>`;
      }).join("")}
    </tbody>
  </table>`;

  if (pager) {
    const from = logs.total === 0 ? 0 : logs.offset + 1;
    const to = Math.min(logs.offset + logs.limit, logs.total);
    pager.innerHTML = `<span class="small">Showing ${from}–${to} of ${logs.total.toLocaleString("en-NG")}</span>
      <span style="display:flex;gap:.5rem">
        <button class="btn btn-outline btn-sm" type="button" data-log-page="-1" ${logs.offset <= 0 ? "disabled" : ""}>Newer</button>
        <button class="btn btn-outline btn-sm" type="button" data-log-page="1" ${to >= logs.total ? "disabled" : ""}>Older</button>
      </span>`;
    qsa("[data-log-page]", pager).forEach(btn => btn.onclick = () => {
      state.logs.offset = Math.max(0, state.logs.offset + Number(btn.dataset.logPage) * state.logs.limit);
      loadLogs({ keepOffset: true });
    });
  }
}

/* Export what is on screen. The file is built here, so it needs no endpoint and
   works even if the log is huge — you export the page you are looking at. */
function exportLogsCsv() {
  const rows = state.logs.rows;
  if (!rows.length) { toast("There is nothing to export yet."); return; }
  const cell = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Date and time (WAT)", "User name", "User email", "Activity type", "Activity or interest", "Path"].map(cell).join(","),
    ...rows.map(row => [
      logTime(row.createdAt),
      row.actor?.name || "",
      row.actor?.email || "",
      typeLabelOf(row),
      row.detail || "",
      row.path || "",
    ].map(cell).join(",")),
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function initLogFilters() {
  const search = qs("#log-search");
  const type = qs("#log-type-filter");
  const from = qs("#log-from");
  const to = qs("#log-to");
  let timer = 0;

  const apply = () => {
    state.logs.q = search?.value.trim() || "";
    state.logs.type = type?.value || "all";
    state.logs.from = from?.value || "";
    state.logs.to = to?.value || "";
    loadLogs();
  };

  search?.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(apply, 400); });
  type?.addEventListener("change", apply);
  from?.addEventListener("change", apply);
  to?.addEventListener("change", apply);
  qs("#log-export-btn")?.addEventListener("click", exportLogsCsv);
}

function renderSettings() {
  const s = state.settings || {};
  qs("#set-phone").value = s.phone || "";
  qs("#set-whatsapp").value = s.whatsapp || "";
  qs("#set-email").value = s.email || "";
  qs("#set-address").value = s.address || "";
  qs("#set-ig").value = s.instagramHandle || "";
  qs("#set-maps").value = s.mapsUrl || "";
  if (s.colors?.primary) qs("#col-primary").value = s.colors.primary;
  if (s.colors?.primaryDark) qs("#col-primary-dark").value = s.colors.primaryDark;
  if (s.colors?.accent) qs("#col-accent").value = s.colors.accent;
  if (s.colors?.bg) qs("#col-bg").value = s.colors.bg;
  if (s.colors?.text) qs("#col-text").value = s.colors.text;
  qs("#promo-enabled").checked = Boolean(s.promo?.enabled);
  qs("#promo-text").value = s.promo?.text || "";
  qs("#promo-link-text").value = s.promo?.linkText || "";
  qs("#promo-link-url").value = s.promo?.linkUrl || "";
  qs("#hero-enabled").checked = s.heroImages?.enabled === true;
  qs("#hero-main").value = s.heroImages?.main || "";
  qs("#hero-top").value = s.heroImages?.top || "";
  qs("#hero-bottom").value = s.heroImages?.bottom || "";
  const defaultChannel = qs("#set-default-channel");
  if (defaultChannel) {
    defaultChannel.value = ["whatsapp", "sms", "email"].includes(s.defaultNotificationChannel)
      ? s.defaultNotificationChannel
      : "whatsapp";
  }
  loadBookingMessageStatus();
}

/* Live channel status for the Booking Messages reference card, from
   /api/health flags (values are never exposed). */
async function loadBookingMessageStatus() {
  const slot = qs("#booking-messages-status");
  if (!slot) return;
  try {
    const res = await ApiService.health();
    const sc = res?.services?.sendchamp || {};
    const waOn = Boolean(sc.messagingConfigured);
    const smsOn = Boolean(sc.smsConfigured);
    const checkOn = Boolean(sc.validationConfigured);
    const emOn = Boolean(res?.services?.email?.configured);
    slot.innerHTML = `<strong>Channels right now:</strong> WhatsApp ${waOn ? "<strong>on</strong>" : "<strong>off</strong>"} · SMS ${smsOn ? "<strong>on</strong>" : "<strong>off</strong>"} · Email ${emOn ? "<strong>on</strong>" : "<strong>off</strong>"} · WhatsApp number check ${checkOn ? "<strong>on</strong>" : "<strong>off</strong>"}.`
      + (waOn ? "" : "<br>WhatsApp is off until SENDCHAMP_API_KEY and SENDCHAMP_WHATSAPP_SENDER are set in Environment variables and the templates are approved in the Sendchamp dashboard.")
      + (checkOn ? "" : "<br>The “is this number on WhatsApp” check needs SENDCHAMP_API_KEY only.")
      + (emOn ? "" : "<br>Email is off until the Brevo API key is set. Guests who chose Email receive nothing until then (WhatsApp and SMS guests are unaffected).");
  } catch {
    slot.textContent = "";
  }
}

async function loadAllData() {
  const results = await Promise.allSettled([
    ApiService.adminStats(),
    ApiService.listApartments(),
    ApiService.listAllBookings(),
    ApiService.listReviews(),
    ApiService.listUsers(),
    ApiService.getSiteSettings(),
  ]);

  const val = (i, fallback) => results[i].status === "fulfilled" ? results[i].value : fallback;
  state.stats = val(0, {});
  state.apartments = val(1, {}).apartments || [];
  state.bookings = val(2, {}).bookings || [];
  state.reviews = val(3, {}).reviews || [];
  state.users = val(4, {}).users || [];
  state.settings = val(5, {}).settings || {};

  renderAnalytics();
  renderReviewApartmentOptions();
  renderApartments();
  renderBookings();
  renderSchedule();
  renderReviews();
  renderUsers();
  renderSettings();

  renderNewsletter();

  /* Name what failed: a bare count ("1 warning") gives nobody anything to
     act on. The reason is logged for the browser console; the toast stays
     plain-English for the owner. */
  const loaderNames = ["Analytics", "Apartments", "Bookings", "Reviews", "Users", "Site settings"];
  const failed = results
    .map((r, i) => (r.status === "rejected" ? { name: loaderNames[i], reason: r.reason } : null))
    .filter(Boolean);
  if (failed.length) {
    failed.forEach(f => console.warn(`Admin load failed: ${f.name}.`, f.reason));
    toast(`Loaded with ${failed.length} warning(s) — ${failed.map(f => f.name).join(", ")} didn't load.`);
  }
}

function bindEvents() {
  qsa(".admin-tab").forEach(btn => btn.onclick = () => switchTab(btn.dataset.tab));
  qs("#sched-prev").onclick = () => {
    scheduleState.month--;
    if (scheduleState.month < 0) { scheduleState.month = 11; scheduleState.year--; }
    renderScheduleCalendar();
    renderScheduleDay();
  };
  qs("#sched-next").onclick = () => {
    scheduleState.month++;
    if (scheduleState.month > 11) { scheduleState.month = 0; scheduleState.year++; }
    renderScheduleCalendar();
    renderScheduleDay();
  };
  qs("#newsletter-refresh")?.addEventListener("click", renderNewsletter);
  qs("#newsletter-copy")?.addEventListener("click", async () => {
    try {
      const { subscribers = [] } = await ApiService.listNewsletter();
      const text = subscribers.map(s => s.email).join("\n");
      if (!text) { toast("No subscribers yet."); return; }
      await navigator.clipboard.writeText(text);
      toast(`${subscribers.length} email(s) copied.`);
    } catch { toast("Could not copy the list."); }
  });
  qs("#newsletter-list")?.addEventListener("click", async e => {
    const btn = e.target.closest("[data-del-newsletter]");
    if (!btn) return;
    try {
      await ApiService.removeNewsletter(btn.dataset.delNewsletter);
      toast("Removed.");
      renderNewsletter();
    } catch (err) { toast(err.message || "Could not remove that address."); }
  });

  qs("#admin-refresh-btn").onclick = async () => {
    try {
      await loadAllData();
      if (state.logs.loaded) await loadLogs({ keepOffset: true });
      toast("Dashboard refreshed.");
    } catch (err) { toast(err.message || "Refresh failed."); }
  };
  qs("#admin-logout-btn").onclick = async () => {
    try { await ApiService.authSignOut(); } catch {}
    SessionService.clear();
    /* The admin's own sign-out is worth a line too, but the page itself is
       excluded from activity logging (see services/activity-service.js). */
    location.href = "../index.html";
  };

  qs("#apt-search").oninput = () => { state.aptPage = 1; renderApartments(); };
  qs("#apt-images").oninput = renderAptPreviews;

  qs("#apt-photo-upload").onchange = async e => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    const area = qs("#apt-images");
    let uploadedCount = 0;

    async function compressImage(file) {
      const MAX_DIM = 1600;
      const QUALITY = 0.8;
      const bitmap = await createImageBitmap(file).catch(() => null);
      if (!bitmap) {
        const dataBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const res = String(reader.result || "");
            resolve(res.includes(",") ? res.split(",")[1] : res);
          };
          reader.onerror = () => reject(new Error("Could not read file."));
          reader.readAsDataURL(file);
        });
        return { fileName: file.name, contentType: file.type || "image/jpeg", dataBase64, bytes: file.size };
      }

      let { width, height } = bitmap;
      if (width > MAX_DIM || height > MAX_DIM) {
        const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
      bitmap.close?.();

      let blob = await new Promise(r => canvas.toBlob(r, "image/webp", QUALITY));
      let contentType = "image/webp";
      let ext = ".webp";
      if (!blob || blob.type !== "image/webp") {
        blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", QUALITY));
        contentType = "image/jpeg";
        ext = ".jpg";
      }

      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.includes(",") ? res.split(",")[1] : res);
        };
        reader.onerror = () => reject(new Error("Could not encode compressed image."));
        reader.readAsDataURL(blob);
      });
      const baseName = file.name.replace(/\.[^.]+$/, "");
      return { fileName: `${baseName}${ext}`, contentType, dataBase64, bytes: blob.size };
    }

    try {
      let totalBefore = 0;
      let totalAfter = 0;
      for (const file of files) {
        totalBefore += file.size;
        const compressed = await compressImage(file);
        if (compressed.bytes > 3 * 1024 * 1024) {
          toast(`Skipped "${file.name}" — still over 3 MB after compression.`);
          continue;
        }
        const result = await ApiService.uploadFile({
          fileName: compressed.fileName,
          contentType: compressed.contentType,
          dataBase64: compressed.dataBase64,
        });
        totalAfter += compressed.bytes;
        area.value = (area.value.trim() ? area.value.trim() + "\n" : "") + (result.url || result.key);
        uploadedCount++;
        renderAptPreviews();
      }
      e.target.value = "";
      if (uploadedCount) {
        const beforeKB = Math.round(totalBefore / 1024);
        const afterKB = Math.round(totalAfter / 1024);
        toast(`Uploaded ${uploadedCount} photo(s) (${beforeKB} KB → ${afterKB} KB).`);
      }
    } catch (err) {
      toast(err.message || "Photo upload failed.");
    }
  };

  qs("#apt-video-upload").onchange = async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast("Video exceeds 6 MB limit. Please compress or use a shorter clip.");
      e.target.value = "";
      return;
    }
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.includes(",") ? res.split(",")[1] : res);
        };
        reader.onerror = () => reject(new Error("Could not read video file."));
        reader.readAsDataURL(file);
      });
      const result = await ApiService.uploadFile({
        fileName: file.name,
        contentType: file.type || "video/mp4",
        dataBase64,
      });
      const area = qs("#apt-videos");
      area.value = (area.value.trim() ? area.value.trim() + "\n" : "") + (result.url || result.key);
      e.target.value = "";
      toast("Video uploaded.");
    } catch (err) {
      toast(err.message || "Video upload failed.");
    }
  };

  qs("#apt-reset-btn").onclick = () => {
    qs("#apt-form").reset();
    qs("#apt-id").value = "";
    qs("#apt-available").checked = true;
    qs("#apt-form-title").textContent = "Add Apartment";
    renderAptPreviews();
  };

  qs("#apt-form").onsubmit = async e => {
    e.preventDefault();
    const images = qs("#apt-images").value.split(/\n+/).map(s => s.trim()).filter(Boolean).map(src => ({ src, alt: qs("#apt-title").value.trim() }));
    const videos = qs("#apt-videos").value.split(/\n+/).map(s => s.trim()).filter(Boolean);
    const highlights = qs("#apt-highlights").value.split(",").map(s => s.trim()).filter(Boolean);
    const amenities = qs("#apt-amenities").value.split(",").map(s => s.trim()).filter(Boolean);
    const blockedDates = qs("#apt-blocked-dates").value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    try {
      await ApiService.saveApartment({
        id: qs("#apt-id").value || undefined,
        title: qs("#apt-title").value.trim(),
        location: qs("#apt-location").value.trim(),
        pricePerNight: qs("#apt-price").value,
        bedrooms: qs("#apt-bedrooms").value,
        bathrooms: qs("#apt-bathrooms").value,
        maxGuests: qs("#apt-guests").value,
        data: {
          city: qs("#apt-city").value.trim() || "Abuja",
          cleaningFee: Number(qs("#apt-cleaning").value || 0),
          deposit: Number(qs("#apt-deposit").value || 0),
          discountPercent: Number(qs("#apt-discount").value || 0),
          featured: qs("#apt-featured").checked,
          available: qs("#apt-available").checked,
          description: qs("#apt-desc").value.trim(),
          highlights,
          amenities,
          images,
          videos,
          blockedDates,
          lat: qs("#apt-lat").value ? Number(qs("#apt-lat").value) : null,
          lng: qs("#apt-lng").value ? Number(qs("#apt-lng").value) : null,
        },
      });
      toast("Apartment saved.");
      qs("#apt-reset-btn").click();
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save apartment."); }
  };

  qs("#booking-search").oninput = renderBookings;
  qs("#booking-status-filter").onchange = renderBookings;

  qs("#rev-form").onsubmit = async e => {
    e.preventDefault();
    try {
      await ApiService.createReview({
        authorName: qs("#rev-author").value.trim(),
        apartmentId: qs("#rev-apt").value.trim() || null,
        rating: qs("#rev-rating").value,
        comment: qs("#rev-comment").value.trim(),
      });
      toast("Review posted.");
      qs("#rev-form").reset();
      await loadAllData();
    } catch (err) { toast(err.message || "Could not post review."); }
  };

  qs("#user-form").onsubmit = async e => {
    e.preventDefault();
    try {
      await ApiService.saveUser({
        fullName: qs("#usr-name").value.trim(),
        email: qs("#usr-email").value.trim(),
        password: qs("#usr-password").value || undefined,
        phone: qs("#usr-phone").value.trim(),
        country: qs("#usr-country").value.trim(),
        role: qs("#usr-role").value,
      });
      toast("User saved.");
      qs("#user-form").reset();
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save user."); }
  };

  qs("#settings-form").onsubmit = async e => {
    e.preventDefault();
    try {
      await ApiService.saveSiteSettings({
        phone: qs("#set-phone").value.trim(),
        whatsapp: qs("#set-whatsapp").value.trim(),
        email: qs("#set-email").value.trim(),
        address: qs("#set-address").value.trim(),
        instagramHandle: qs("#set-ig").value.trim(),
        mapsUrl: qs("#set-maps").value.trim(),
        defaultNotificationChannel: ["whatsapp", "sms", "email"].includes(qs("#set-default-channel")?.value)
          ? qs("#set-default-channel").value
          : "whatsapp",
        colors: {
          primary: qs("#col-primary").value,
          primaryDark: qs("#col-primary-dark").value,
          accent: qs("#col-accent").value,
          bg: qs("#col-bg").value,
          text: qs("#col-text").value,
        },
        promo: {
          enabled: qs("#promo-enabled").checked,
          text: qs("#promo-text").value.trim(),
          linkText: qs("#promo-link-text").value.trim(),
          linkUrl: qs("#promo-link-url").value.trim(),
        },
        heroImages: {
          enabled: qs("#hero-enabled").checked,
          main: qs("#hero-main").value.trim(),
          top: qs("#hero-top").value.trim(),
          bottom: qs("#hero-bottom").value.trim(),
        },
      });
      toast("Site settings, colors & promo saved.");
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save settings."); }
  };
}

async function init() {
  if (!gateEl || !appEl) return;
  try {
    const { user } = await ApiService.me();
    if (!user || user.role !== "admin") {
      gateEl.innerHTML = `<div class="admin-card">
        <h2>Admin access required</h2>
        <p class="small">Your account does not have admin permission.</p>
        <a class="btn btn-primary" href="${pageUrl("profile.html")}" style="margin-top:1rem">Back to profile</a>
      </div>`;
      return;
    }
    qs("#admin-user-label").textContent = `${user.name || user.email} · Admin`;
    gateEl.hidden = true;
    appEl.hidden = false;
    bindEvents();
let aptMap = null;
let aptMarker = null;

function renderAptMapPreview(lat, lng) {
  const el = qs("#apt-map-picker");
  if (!el) return;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) {
    el.innerHTML = `<iframe title="Map preview" width="100%" height="260" style="border:0;display:block;border-radius:8px" loading="lazy"
      src="https://maps.google.com/maps?q=Mabushi,Abuja,Nigeria&z=13&output=embed"></iframe>`;
    return;
  }
  el.innerHTML = `<iframe title="Apartment pin preview" width="100%" height="260" style="border:0;display:block;border-radius:8px" loading="lazy"
    src="https://maps.google.com/maps?q=${nLat},${nLng}&z=16&output=embed"></iframe>`;
}

function setAptMapPin(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  qs("#apt-lat").value = lat.toFixed(6);
  qs("#apt-lng").value = lng.toFixed(6);
  qs("#apt-map-status").textContent = `Pin set (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
  renderAptMapPreview(lat, lng);
}

function clearAptMapPin() {
  if (qs("#apt-lat")) qs("#apt-lat").value = "";
  if (qs("#apt-lng")) qs("#apt-lng").value = "";
  if (qs("#apt-map-status")) qs("#apt-map-status").textContent = "No pin set";
  renderAptMapPreview(null, null);
}

function initAptMapPicker() {
  const el = qs("#apt-map-picker");
  if (!el || el.dataset.bound === "true") return;
  el.dataset.bound = "true";
  const curLat = qs("#apt-lat")?.value;
  const curLng = qs("#apt-lng")?.value;
  renderAptMapPreview(curLat ? Number(curLat) : null, curLng ? Number(curLng) : null);

  qs("#apt-map-search-btn")?.addEventListener("click", async () => {
    const q = qs("#apt-map-search").value.trim();
    if (!q) return;
    try {
      // Photon (Komoot) — free, CORS-friendly OpenStreetMap geocoder
      const res = await fetch(`https://photon.komoot.io/api/?limit=1&q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        const f = data?.features?.[0];
        if (f?.geometry?.coordinates?.length >= 2) {
          const [lon, lat] = f.geometry.coordinates;
          setAptMapPin(Number(lat), Number(lon));
          const p = f.properties || {};
          toast(`Found: ${[p.name, p.city || p.state].filter(Boolean).join(", ") || q}`);
          return;
        }
      }
      toast("Place not found. Try a more specific street or area.");
    } catch {
      toast("Could not search location right now.");
    }
  });

  qs("#apt-map-gps-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) { toast("GPS is not supported in this browser."); return; }
    toast("Getting your current location…");
    navigator.geolocation.getCurrentPosition(
      pos => {
        setAptMapPin(pos.coords.latitude, pos.coords.longitude);
        toast("Pin set to your current location.");
      },
      () => toast("Could not access GPS. Check browser location permissions."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  qs("#apt-map-clear-btn")?.addEventListener("click", clearAptMapPin);
}

function renderSetMapsPreview(url) {
  const el = qs("#set-maps-preview");
  if (!el) return;
  const raw = String(url || "").trim();
  const m = raw.match(/query=([^&]+)/i) || raw.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const q = m ? (m[2] ? `${m[1]},${m[2]}` : decodeURIComponent(m[1])) : "";
  if (!q) { el.innerHTML = ""; return; }
  el.innerHTML = `<iframe title="Site map preview" width="100%" height="200" style="border:1px solid var(--color-border);display:block;border-radius:8px" loading="lazy"
    src="https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed"></iframe>`;
}

qs("#set-maps")?.addEventListener("input", e => renderSetMapsPreview(e.target.value));

qs("#set-maps-gps-btn")?.addEventListener("click", () => {
  if (!navigator.geolocation) { toast("GPS is not supported in this browser."); return; }
  toast("Getting your current location…");
  navigator.geolocation.getCurrentPosition(
    pos => {
      const url = `https://www.google.com/maps/search/?api=1&query=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
      if (qs("#set-maps")) qs("#set-maps").value = url;
      renderSetMapsPreview(url);
      toast("Google Maps URL set to your current location.");
    },
    () => toast("Could not access GPS. Check browser location permissions."),
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

    initAptMapPicker();
    initLogFilters();
    await loadAllData();
  } catch {
    location.href = pageUrl("login.html");
  }
}

init();
