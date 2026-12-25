import { qs, qsa, escapeHtml, pageUrl } from "../utils/helpers.js";
import { ApiService } from "../services/api-service.js";
import { StorageService } from "../services/storage-service.js";
import { toast } from "../components/notifications.js";

const gateEl = qs("#admin-gate");
const appEl = qs("#admin-app");

let state = {
  stats: null,
  apartments: [],
  bookings: [],
  locations: [],
  reviews: [],
  users: [],
  settings: {},
  uploads: [],
};

function fmtMoney(n) {
  return "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 });
}

function fmtDate(d) {
  return d ? String(d).slice(0, 10) : "—";
}

function switchTab(name) {
  qsa(".admin-tab").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === name));
  qsa(".admin-panel").forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
}

function renderAnalytics() {
  const t = state.stats?.totals || {};
  const kpis = [
    { label: "Total Revenue", value: fmtMoney(t.total_revenue), sub: `Avg ${fmtMoney(t.avg_booking_value)} / booking` },
    { label: "Total Bookings", value: String(t.total_bookings || 0), sub: `${t.confirmed_bookings || 0} confirmed · ${t.pending_bookings || 0} pending` },
    { label: "Apartments", value: String(t.total_apartments || 0), sub: "Managed in Postgres" },
    { label: "Registered Users", value: String(t.total_users || 0), sub: "Guests & admins" },
    { label: "Reviews", value: String(state.reviews.length), sub: "Live database reviews" },
    { label: "Locations", value: String(state.locations.length), sub: "Neighborhoods managed" },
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

function renderApartments() {
  const wrap = qs("#apartments-table-wrap");
  if (!state.apartments.length) {
    wrap.innerHTML = `<p class="small">No apartments in Postgres yet. Use the form above to add one.</p>`;
    return;
  }
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Title</th><th>Location</th><th>Price/Night</th><th>Beds/Baths</th><th>Guests</th><th>Actions</th></tr></thead>
    <tbody>
      ${state.apartments.map(a => `<tr>
        <td><strong>${escapeHtml(a.title)}</strong></td>
        <td>${escapeHtml(a.location || "—")}</td>
        <td>${a.price_per_night != null ? escapeHtml(fmtMoney(a.price_per_night)) : "—"}</td>
        <td>${a.bedrooms ?? "—"} / ${a.bathrooms ?? "—"}</td>
        <td>${a.max_guests ?? "—"}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-outline btn-sm" data-edit-apt="${escapeHtml(a.id)}" type="button">Edit</button>
          <button class="btn btn-outline btn-sm" data-del-apt="${escapeHtml(a.id)}" type="button">Delete</button>
        </td>
      </tr>`).join("")}
    </tbody>
  </table>`;

  qsa("[data-edit-apt]", wrap).forEach(btn => btn.onclick = () => {
    const a = state.apartments.find(x => x.id === btn.dataset.editApt);
    if (!a) return;
    qs("#apt-id").value = a.id;
    qs("#apt-title").value = a.title || "";
    qs("#apt-location").value = a.location || "";
    qs("#apt-price").value = a.price_per_night ?? "";
    qs("#apt-bedrooms").value = a.bedrooms ?? "";
    qs("#apt-bathrooms").value = a.bathrooms ?? "";
    qs("#apt-guests").value = a.max_guests ?? "";
    qs("#apt-desc").value = a.data?.description || "";
    qs("#apt-form-title").textContent = "Edit Apartment";
  });

  qsa("[data-del-apt]", wrap).forEach(btn => btn.onclick = async () => {
    if (!confirm("Delete this apartment?")) return;
    try { await ApiService.deleteApartment(btn.dataset.delApt); toast("Apartment deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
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
    <thead><tr><th>Ref</th><th>Guest</th><th>Apartment</th><th>Dates</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>
      ${filtered.map(b => `<tr>
        <td><strong>${escapeHtml(b.reference)}</strong></td>
        <td>${escapeHtml(b.guest_name)}<br><small>${escapeHtml(b.guest_email)}</small></td>
        <td>${escapeHtml(b.apartment_id)}</td>
        <td>${escapeHtml(fmtDate(b.check_in))} → ${escapeHtml(fmtDate(b.check_out))}</td>
        <td>${b.total_amount != null ? escapeHtml(fmtMoney(b.total_amount)) : "—"}</td>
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
    if (!confirm("Delete this booking?")) return;
    try { await ApiService.deleteBooking(btn.dataset.delBooking); toast("Booking deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

function renderLocations() {
  const wrap = qs("#locations-table-wrap");
  if (!state.locations.length) { wrap.innerHTML = `<p class="small">No locations yet.</p>`; return; }
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Name</th><th>City</th><th>Description</th><th>Actions</th></tr></thead>
    <tbody>
      ${state.locations.map(l => `<tr>
        <td><strong>${escapeHtml(l.name)}</strong></td>
        <td>${escapeHtml(l.city || "—")}</td>
        <td>${escapeHtml(l.description || "—")}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-outline btn-sm" data-edit-loc="${escapeHtml(l.id)}" type="button">Edit</button>
          <button class="btn btn-outline btn-sm" data-del-loc="${escapeHtml(l.id)}" type="button">Delete</button>
        </td>
      </tr>`).join("")}
    </tbody>
  </table>`;

  qsa("[data-edit-loc]", wrap).forEach(btn => btn.onclick = () => {
    const l = state.locations.find(x => x.id === btn.dataset.editLoc);
    if (!l) return;
    qs("#loc-id").value = l.id;
    qs("#loc-name").value = l.name || "";
    qs("#loc-city").value = l.city || "";
    qs("#loc-desc").value = l.description || "";
  });

  qsa("[data-del-loc]", wrap).forEach(btn => btn.onclick = async () => {
    if (!confirm("Delete this location?")) return;
    try { await ApiService.deleteLocation(btn.dataset.delLoc); toast("Location deleted."); await loadAllData(); }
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
    if (!confirm("Delete this review?")) return;
    try { await ApiService.deleteReview(btn.dataset.delRev); toast("Review deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
}

function renderUsers() {
  const wrap = qs("#users-table-wrap");
  if (!state.users.length) { wrap.innerHTML = `<p class="small">No users yet.</p>`; return; }
  wrap.innerHTML = `<table class="admin-table">
    <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Joined</th><th>Actions</th></tr></thead>
    <tbody>
      ${state.users.map(u => `<tr>
        <td>${escapeHtml(u.full_name || "—")}</td>
        <td>${escapeHtml(u.email)}</td>
        <td>${escapeHtml(u.phone || "—")}</td>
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
    if (!confirm("Delete this user?")) return;
    try { await ApiService.deleteUser(btn.dataset.delUser); toast("User deleted."); await loadAllData(); }
    catch (err) { toast(err.message || "Delete failed."); }
  });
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
  qs("#hero-main").value = s.heroImages?.main || "";
  qs("#hero-top").value = s.heroImages?.top || "";
  qs("#hero-bottom").value = s.heroImages?.bottom || "";
}

function renderUploads() {
  qs("#upload-list").innerHTML = state.uploads.map(u => `
    <div class="upload-item">
      <span><strong>${escapeHtml(u.key)}</strong> (${Math.round(u.size / 1024)} KB · ${escapeHtml(u.contentType)})</span>
      <span class="admin-status-pill confirmed">Uploaded</span>
    </div>
  `).join("");
}

async function loadAllData() {
  const results = await Promise.allSettled([
    ApiService.adminStats(),
    ApiService.listApartments(),
    ApiService.listAllBookings(),
    ApiService.listLocations(),
    ApiService.listReviews(),
    ApiService.listUsers(),
    ApiService.getSiteSettings(),
  ]);

  const val = (i, fallback) => results[i].status === "fulfilled" ? results[i].value : fallback;
  const failed = results.filter(r => r.status === "rejected");

  state.stats = val(0, {});
  state.apartments = val(1, {}).apartments || [];
  state.bookings = val(2, {}).bookings || [];
  state.locations = val(3, {}).locations || [];
  state.reviews = val(4, {}).reviews || [];
  state.users = val(5, {}).users || [];
  state.settings = val(6, {}).settings || {};

  renderAnalytics();
  renderApartments();
  renderBookings();
  renderLocations();
  renderReviews();
  renderUsers();
  renderSettings();

  if (failed.length) {
    console.warn("Some admin endpoints failed:", failed.map(f => f.reason?.message));
    toast(`Loaded with ${failed.length} warning(s). Check console for details.`);
  }
}

function bindEvents() {
  qsa(".admin-tab").forEach(btn => btn.onclick = () => switchTab(btn.dataset.tab));
  qs("#admin-refresh-btn").onclick = async () => {
    try { await loadAllData(); toast("Dashboard refreshed."); }
    catch (err) { toast(err.message || "Refresh failed."); }
  };
  qs("#admin-logout-btn").onclick = async () => {
    try { await ApiService.authSignOut(); } catch {}
    StorageService.setLoggedIn(false);
    location.href = "../index.html";
  };

  qs("#apt-reset-btn").onclick = () => {
    qs("#apt-form").reset();
    qs("#apt-id").value = "";
    qs("#apt-form-title").textContent = "Add Apartment";
  };
  qs("#apt-form").onsubmit = async e => {
    e.preventDefault();
    try {
      await ApiService.saveApartment({
        id: qs("#apt-id").value || undefined,
        title: qs("#apt-title").value.trim(),
        location: qs("#apt-location").value.trim(),
        pricePerNight: qs("#apt-price").value,
        bedrooms: qs("#apt-bedrooms").value,
        bathrooms: qs("#apt-bathrooms").value,
        maxGuests: qs("#apt-guests").value,
        data: { description: qs("#apt-desc").value.trim() },
      });
      toast("Apartment saved.");
      qs("#apt-reset-btn").click();
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save apartment."); }
  };

  qs("#booking-search").oninput = renderBookings;
  qs("#booking-status-filter").onchange = renderBookings;

  qs("#loc-reset-btn").onclick = () => {
    qs("#loc-form").reset();
    qs("#loc-id").value = "";
  };
  qs("#loc-form").onsubmit = async e => {
    e.preventDefault();
    try {
      await ApiService.saveLocation({
        id: qs("#loc-id").value || undefined,
        name: qs("#loc-name").value.trim(),
        city: qs("#loc-city").value.trim(),
        description: qs("#loc-desc").value.trim(),
      });
      toast("Location saved.");
      qs("#loc-reset-btn").click();
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save location."); }
  };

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
          main: qs("#hero-main").value.trim(),
          top: qs("#hero-top").value.trim(),
          bottom: qs("#hero-bottom").value.trim(),
        },
      });
      toast("Site settings, colors & promo saved.");
      await loadAllData();
    } catch (err) { toast(err.message || "Could not save settings."); }
  };

  qs("#upload-form").onsubmit = async e => {
    e.preventDefault();
    const input = qs("#upload-file");
    const file = input.files?.[0];
    if (!file) return;
    const btn = qs("#upload-btn");
    btn.disabled = true;
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.includes(",") ? res.split(",")[1] : res);
        };
        reader.onerror = () => reject(new Error("Could not read file."));
        reader.readAsDataURL(file);
      });
      const result = await ApiService.uploadFile({
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        dataBase64,
      });
      state.uploads.unshift(result);
      renderUploads();
      input.value = "";
      toast("Uploaded to Neon Object Storage.");
    } catch (err) {
      toast(err.message || "Upload failed.");
    } finally {
      btn.disabled = false;
    }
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
    await loadAllData();
  } catch {
    location.href = pageUrl("login.html");
  }
}

init();
