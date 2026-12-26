import { qs, qsa, escapeHtml, pageUrl, assetUrl, todayISO } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";
import { ApiService } from "../services/api-service.js";
import { BookingService } from "../services/booking-service.js";
import { ApartmentService } from "../services/apartment-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { formatPrice, formatDate, formatDateTime, plural } from "../utils/formatters.js";
import { isEmail, isPhone, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";
import { confirmModal } from "../components/modal.js";
import { installAppCardHTML, initInstallAppCard } from "../components/install-app.js";
import { CONFIG } from "../config.js";

/* Role-based authentication powered by Neon Auth + Postgres user_profiles. */

const loginForm = qs("#login-form");
loginForm?.addEventListener("submit", async e => {
  e.preventDefault();
  const email = qs("#login-email").value.trim();
  const password = qs("#login-password").value;
  let ok = setFieldError(qs("#login-email"), isEmail(email) ? "" : "Enter a valid email address");
  ok = setFieldError(qs("#login-password"), password.length >= 6 ? "" : "Password must be at least 6 characters") && ok;
  if (!ok) return;

  const btn = loginForm.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    await ApiService.authSignIn(email, password);
    const { user } = await ApiService.me();
    const parts = (user.name || "").trim().split(/\s+/);
    StorageService.saveProfile({
      firstName: parts[0] || email.split("@")[0],
      lastName: parts.slice(1).join(" "),
      email: user.email,
      phone: user.phone || "",
      country: user.country || "Nigeria",
      role: user.role || "guest",
    });
    StorageService.setLoggedIn(true);
    toast(user.role === "admin" ? "Welcome back, Admin." : "Welcome back.");
    setTimeout(() => { location.href = pageUrl("profile.html"); }, 450);
  } catch (err) {
    toast(err.message || "Invalid email or password.");
  } finally {
    if (btn) btn.disabled = false;
  }
});

const registerForm = qs("#register-form");
registerForm?.addEventListener("submit", async e => {
  e.preventDefault();
  let ok = true;
  const firstName = qs("#reg-first").value.trim();
  const lastName = qs("#reg-last").value.trim();
  const email = qs("#reg-email").value.trim();
  const phone = qs("#reg-phone").value.trim();
  const country = qs("#reg-country").value;
  const password = qs("#reg-password").value;

  ok = setFieldError(qs("#reg-first"), isRequired(firstName) ? "" : "Enter your first name") && ok;
  ok = setFieldError(qs("#reg-last"), isRequired(lastName) ? "" : "Enter your last name") && ok;
  ok = setFieldError(qs("#reg-email"), isEmail(email) ? "" : "Enter a valid email address") && ok;
  ok = setFieldError(qs("#reg-phone"), isPhone(phone) ? "" : "Enter a valid phone number") && ok;
  ok = setFieldError(qs("#reg-password"), password.length >= 8 ? "" : "Use at least 8 characters") && ok;
  ok = setFieldError(qs("#reg-confirm"),
    qs("#reg-confirm").value === password ? "" : "Passwords do not match") && ok;
  if (!ok) return;

  const btn = registerForm.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    await ApiService.authSignUp(`${firstName} ${lastName}`.trim(), email, password);
    StorageService.saveProfile({ firstName, lastName, email, phone, country, role: "guest" });
    StorageService.setLoggedIn(true);
    toast("Account created.");
    setTimeout(() => { location.href = pageUrl("profile.html"); }, 500);
  } catch (err) {
    toast(err.message || "Could not create account.");
  } finally {
    if (btn) btn.disabled = false;
  }
});

const forgotForm = qs("#forgot-form");
forgotForm?.addEventListener("submit", e => {
  e.preventDefault();
  const email = qs("#forgot-email").value;
  if (!setFieldError(qs("#forgot-email"), isEmail(email) ? "" : "Enter a valid email address")) return;
  /* There is no email service on this site yet, so promise nothing we cannot do. */
  const wa = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(`Password reset request for ${email}`)}`;
  qs("#forgot-result").innerHTML =
    `<div class="notice">We can't send email resets yet. Message us on WhatsApp from the address you signed up with and we will reset it for you —
      <a href="${wa}" target="_blank" rel="noopener">open WhatsApp</a>.</div>`;
});

/* Profile */
const profileRoot = qs("#profile-root");
if (profileRoot) {
  const renderProfile = (profile) => {
    const initials = `${profile.firstName?.[0] || ""}${profile.lastName?.[0] || ""}`.toUpperCase() || "G";
    const isAdmin = profile.role === "admin";
    profileRoot.innerHTML = `<div class="card info-card">
      <div class="profile-head">
        <div class="avatar" aria-hidden="true">${escapeHtml(initials)}</div>
        <div>
          <div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap">
            <h2 style="font-size:1.7rem">${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</h2>
            ${isAdmin ? `<span class="badge badge-success">Admin</span>` : ""}
          </div>
          <p>${escapeHtml(profile.email)}</p>
        </div>
      </div>
      <dl class="kv" style="margin-top:1.6rem">
        <dt>Email</dt><dd>${escapeHtml(profile.email)}</dd>
        <dt>Phone</dt><dd>${escapeHtml(profile.phone || "Not added")}</dd>
        <dt>Country</dt><dd>${escapeHtml(profile.country || "Nigeria")}</dd>
        <dt>Wishlist</dt><dd>${plural(StorageService.getWishlist().length, "saved apartment")}</dd>
        <dt>Bookings</dt><dd>${plural(BookingService.getGuestBookings().length, "booking")}</dd>
      </dl>
      <div style="display:flex;gap:.7rem;margin-top:1.8rem;flex-wrap:wrap">
        ${isAdmin ? `<a class="btn btn-primary" data-no-spa href="${pageUrl("admin.html")}">Admin Dashboard</a>` : ""}
        <a class="btn ${isAdmin ? "btn-outline" : "btn-primary"}" href="${pageUrl("edit-profile.html")}">Edit profile</a>
        <a class="btn btn-outline" href="${pageUrl("my-bookings.html")}">My bookings</a>
        <a class="btn btn-outline" href="${pageUrl("wishlist.html")}">Wishlist</a>
        <button class="btn btn-outline" id="logout-btn">Log out</button>
      </div>
      <hr style="border:none;border-top:1px solid var(--color-border);margin-block:1.6rem">
      <p class="form-note">Account synced with Neon Auth.</p>
    </div>
    ${installAppCardHTML()}`;
    initInstallAppCard(profileRoot);
    qs("#logout-btn").onclick = async () => {
      try { await ApiService.authSignOut(); } catch {}
      StorageService.setLoggedIn(false);
      toast("Logged out.");
      setTimeout(() => location.href = "../index.html", 500);
    };
  };

  const cached = StorageService.getProfile();
  if (StorageService.isLoggedIn() && cached) {
    renderProfile(cached);
  } else {
    profileRoot.innerHTML = `<div class="empty-state"><h3>You are not logged in</h3>
      <p>Log in to see your profile, bookings and wishlist.</p>
      <a class="btn btn-primary" href="${pageUrl("login.html")}">Log in</a></div>`;
  }

  ApiService.me().then(({ user }) => {
    if (!user) return;
    const parts = (user.name || "").trim().split(/\s+/);
    const fresh = {
      firstName: parts[0] || user.email.split("@")[0],
      lastName: parts.slice(1).join(" "),
      email: user.email,
      phone: user.phone || "",
      country: user.country || "Nigeria",
      role: user.role || "guest",
    };
    StorageService.saveProfile(fresh);
    StorageService.setLoggedIn(true);
    renderProfile(fresh);
  }).catch(() => {});
}

/* Edit profile */
const editForm = qs("#edit-profile-form");
if (editForm) {
  const profile = StorageService.getProfile() || {};
  qs("#edit-first").value = profile.firstName || "";
  qs("#edit-last").value = profile.lastName || "";
  qs("#edit-email").value = profile.email || "";
  qs("#edit-phone").value = profile.phone || "";
  qs("#edit-country").value = profile.country || "Nigeria";
  editForm.addEventListener("submit", async e => {
    e.preventDefault();
    let ok = true;
    ok = setFieldError(qs("#edit-first"), isRequired(qs("#edit-first").value) ? "" : "Enter your first name") && ok;
    ok = setFieldError(qs("#edit-email"), isEmail(qs("#edit-email").value) ? "" : "Enter a valid email address") && ok;
    ok = setFieldError(qs("#edit-phone"),
      !qs("#edit-phone").value || isPhone(qs("#edit-phone").value) ? "" : "Enter a valid phone number") && ok;
    if (!ok) return;

    const firstName = qs("#edit-first").value.trim();
    const lastName = qs("#edit-last").value.trim();
    const email = qs("#edit-email").value.trim();
    const phone = qs("#edit-phone").value.trim();
    const country = qs("#edit-country").value;
    const saveBtn = editForm.querySelector('button[type="submit"]');
    const originalText = saveBtn?.textContent || "Save changes";
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving…"; }

    try {
      /* Save to Postgres first, then mirror it locally. */
      await ApiService.saveMyProfile({ name: `${firstName} ${lastName}`.trim(), phone, country });
      StorageService.saveProfile({
        ...(StorageService.getProfile() || {}),
        firstName, lastName, email, phone, country,
      });
      toast("Profile updated.");
      setTimeout(() => location.href = pageUrl("profile.html"), 600);
    } catch (err) {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = originalText; }
      toast(err.message || "Could not save your profile. Please try again.");
    }
  });
}

/* My bookings */
const bookingsRoot = qs("#my-bookings-root");
if (bookingsRoot) {
  let tab = "upcoming";
  let serverBookings = [];
  let renderedBookings = [];
  const profileEmail = String(StorageService.getProfile()?.email || "").toLowerCase();

  /* Pull confirmed bookings (and their payment timestamps) from Neon so the
     guest sees the same payment date + time as Admin and the receipt. */
  const normalizeServerBooking = (b) => {
    const name = String(b.guest_name || "").trim();
    const [firstName, ...rest] = name.split(" ");
    return {
      reference: b.reference,
      apartmentId: b.apartment_id,
      checkIn: String(b.check_in || "").slice(0, 10),
      checkOut: String(b.check_out || "").slice(0, 10),
      status: b.status,
      total: b.total_amount != null ? Number(b.total_amount) : 0,
      guest: { firstName, lastName: rest.join(" "), email: b.guest_email, phone: b.guest_phone },
      paidAt: b.paid_at || null,
      createdAt: b.created_at || null,
      fromServer: true,
    };
  };

  async function loadServerBookings() {
    const profile = StorageService.getProfile();
    if (!StorageService.isLoggedIn() || !profile?.email) return [];
    try {
      const res = await ApiService.lookupBooking({ email: profile.email });
      return (res.bookings || []).map(normalizeServerBooking);
    } catch { return []; }
  }

  function render() {
    const today = todayISO();
    const local = BookingService.getGuestBookings();
    // Server rows win (they hold the real paid_at), local rows fill the gaps.
    const seen = new Set(serverBookings.map(b => String(b.reference).toUpperCase()));
    const all = [...serverBookings, ...local.filter(b => !seen.has(String(b.reference).toUpperCase()))];
    const groups = {
      upcoming: all.filter(b => b.status !== "cancelled" && b.checkOut >= today),
      past: all.filter(b => b.status !== "cancelled" && b.checkOut < today),
      cancelled: all.filter(b => b.status === "cancelled")
    };
    qsa("[data-booking-tab]").forEach(b => {
      b.classList.toggle("active", b.dataset.bookingTab === tab);
      b.textContent = `${b.dataset.label} (${groups[b.dataset.bookingTab].length})`;
    });
    const list = groups[tab];
    renderedBookings = list;
    bookingsRoot.innerHTML = list.length ? list.map(b => {
      const a = ApartmentService.getById(b.apartmentId);
      const isStored = StorageService.getBookings().some(x => x.reference === b.reference);
      const mineOnServer = Boolean(b.fromServer && profileEmail
        && String(b.guest?.email || "").toLowerCase() === profileEmail);
      const canCancel = tab === "upcoming" && (isStored || mineOnServer);
      return `<article class="card booking-row" style="margin-bottom:1rem">
        ${a?.images?.[0] ? `<img src="${assetUrl(a.images[0].src)}" alt="${escapeHtml(a.images[0].alt)}" loading="lazy">` : `<div></div>`}
        <div>
          <div class="flex-between"><h3 style="font-size:1.1rem">${a ? escapeHtml(a.name) : "Apartment"}</h3>
          <span class="badge ${b.status === "cancelled" ? "" : "badge-success"}">${escapeHtml(b.status)}</span></div>
          <p class="small">Reference <strong>${escapeHtml(b.reference)}</strong> ·
            ${formatDate(b.checkIn)} → ${formatDate(b.checkOut)}${b.nights ? ` · ${plural(b.nights, "night")}` : ""}</p>
          ${b.paidAt
            ? `<p class="small">Payment <strong>${escapeHtml(formatDateTime(b.paidAt))}</strong> · ${escapeHtml(formatPrice(b.total))}</p>`
            : b.status === "pending"
              ? `<p class="small">Payment <em>not completed yet</em></p>`
              : ""}
          <p class="price">${formatPrice(b.total)}</p>
        </div>
        <div style="display:grid;gap:.5rem">
          ${tab !== "cancelled" ? `<a class="btn btn-primary btn-sm" href="${pageUrl("booking-success.html")}?ref=${encodeURIComponent(b.reference)}">View receipt</a>` : ""}
          ${a ? `<a class="btn btn-outline btn-sm" href="${pageUrl("apartment-details.html")}?slug=${a.slug}">View apartment</a>` : ""}
          ${canCancel ? `<button class="btn btn-outline btn-sm" data-cancel="${escapeHtml(b.reference)}">Cancel booking</button>` : ""}
        </div>
      </article>`;
    }).join("")
    : `<div class="empty-state"><h3>No ${tab} bookings</h3>
         <p>${tab === "upcoming" ? "When you book a stay, it will appear here." : "Nothing here yet."}</p>
         <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Explore apartments</a></div>`;
    qsa("[data-cancel]").forEach(btn => btn.onclick = async () => {
      const reference = btn.dataset.cancel;
      const booking = renderedBookings.find(b => b.reference === reference) || {};
      const email = String(booking.guest?.email || profileEmail || "").trim();

      if (booking.fromServer && !email) {
        toast("Sign in with the email you booked with, or message us on WhatsApp to cancel.");
        return;
      }

      const ok = await confirmModal({ title: "Cancel this booking?",
        message: `Booking ${reference} will be cancelled and the dates released.`,
        confirmText: "Yes, cancel it" });
      if (!ok) return;

      const originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = "Cancelling…";

      try {
        if (email) {
          await ApiService.cancelBooking({ reference, email });
          serverBookings = serverBookings.map(b =>
            b.reference === reference ? { ...b, status: "cancelled" } : b);
        }
        /* Keep the browser's copy in step with the server. */
        if (StorageService.getBookings().some(b => b.reference === reference)) {
          StorageService.updateBooking(reference, { status: "cancelled" });
        }
        toast("Booking cancelled.");
        render();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = originalText;
        toast(err.message || "Could not cancel this booking. Please message us on WhatsApp.");
      }
    });
  }
  qsa("[data-booking-tab]").forEach(b => b.onclick = () => { tab = b.dataset.bookingTab; render(); });
  render();
  loadServerBookings().then(rows => {
    if (!rows.length) return;
    serverBookings = rows;
    render();
  });
}

/* Wishlist */
const wishlistRoot = qs("#wishlist-root");
if (wishlistRoot) {
  function render() {
    const list = StorageService.getWishlist()
      .map(id => ApartmentService.getById(id)).filter(Boolean);
    wishlistRoot.innerHTML = list.length
      ? `<div class="property-grid">${propertyGridHTML(list)}</div>`
      : `<div class="empty-state"><h3>Your wishlist is empty</h3>
           <p>Tap the heart on any apartment to save it here for later.</p>
           <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Explore apartments</a></div>`;
  }
  document.addEventListener("wishlist-changed", render);
  render();
}
