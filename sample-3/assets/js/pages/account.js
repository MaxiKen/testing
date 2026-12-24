import { qs, qsa, escapeHtml, pageUrl, assetUrl, todayISO } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";
import { BookingService } from "../services/booking-service.js";
import { ApartmentService } from "../services/apartment-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { formatPrice, formatDate, plural } from "../utils/formatters.js";
import { isEmail, isPhone, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";
import { confirmModal } from "../components/modal.js";

/* NOTE: authentication here is a frontend simulation only.
   Passwords are never stored. Connect a real backend auth
   service before accepting real user accounts. */

const loginForm = qs("#login-form");
loginForm?.addEventListener("submit", e => {
  e.preventDefault();
  const email = qs("#login-email").value;
  let ok = setFieldError(qs("#login-email"), isEmail(email) ? "" : "Enter a valid email address");
  ok = setFieldError(qs("#login-password"), qs("#login-password").value.length >= 6 ? "" : "Password must be at least 6 characters (demo)") && ok;
  if (!ok) return;
  if (!StorageService.getProfile()) {
    const name = email.split("@")[0].replace(/[._-]+/g, " ");
    StorageService.saveProfile({ firstName: name.split(" ")[0], lastName: name.split(" ")[1] || "",
      email, phone: "", country: "Nigeria" });
  }
  StorageService.setLoggedIn(true);
  toast("Welcome back (demo login).");
  setTimeout(() => location.href = pageUrl("profile.html"), 500);
});

const registerForm = qs("#register-form");
registerForm?.addEventListener("submit", e => {
  e.preventDefault();
  let ok = true;
  ok = setFieldError(qs("#reg-first"), isRequired(qs("#reg-first").value) ? "" : "Enter your first name") && ok;
  ok = setFieldError(qs("#reg-last"), isRequired(qs("#reg-last").value) ? "" : "Enter your last name") && ok;
  ok = setFieldError(qs("#reg-email"), isEmail(qs("#reg-email").value) ? "" : "Enter a valid email address") && ok;
  ok = setFieldError(qs("#reg-phone"), isPhone(qs("#reg-phone").value) ? "" : "Enter a valid phone number") && ok;
  ok = setFieldError(qs("#reg-password"), qs("#reg-password").value.length >= 8 ? "" : "Use at least 8 characters") && ok;
  ok = setFieldError(qs("#reg-confirm"),
    qs("#reg-confirm").value === qs("#reg-password").value ? "" : "Passwords do not match") && ok;
  if (!ok) return;
  StorageService.saveProfile({ firstName: qs("#reg-first").value.trim(),
    lastName: qs("#reg-last").value.trim(), email: qs("#reg-email").value.trim(),
    phone: qs("#reg-phone").value.trim(), country: qs("#reg-country").value });
  StorageService.setLoggedIn(true);
  toast("Account created (demo — stored only in this browser).");
  setTimeout(() => location.href = pageUrl("profile.html"), 600);
});

const forgotForm = qs("#forgot-form");
forgotForm?.addEventListener("submit", e => {
  e.preventDefault();
  const email = qs("#forgot-email").value;
  if (!setFieldError(qs("#forgot-email"), isEmail(email) ? "" : "Enter a valid email address")) return;
  qs("#forgot-result").innerHTML =
    `<div class="notice">Demo only: in the live site, a password-reset link would be emailed to <strong>${escapeHtml(email)}</strong>.</div>`;
});

/* Profile */
const profileRoot = qs("#profile-root");
if (profileRoot) {
  const profile = StorageService.getProfile();
  if (!StorageService.isLoggedIn() || !profile) {
    profileRoot.innerHTML = `<div class="empty-state"><h3>You are not logged in</h3>
      <p>Log in to see your profile, bookings and wishlist.</p>
      <a class="btn btn-primary" href="${pageUrl("login.html")}">Log in</a></div>`;
  } else {
    const initials = `${profile.firstName?.[0] || ""}${profile.lastName?.[0] || ""}`.toUpperCase() || "G";
    profileRoot.innerHTML = `<div class="card info-card">
      <div class="profile-head">
        <div class="avatar" aria-hidden="true">${escapeHtml(initials)}</div>
        <div><h2 style="font-size:1.7rem">${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</h2>
        <p>${escapeHtml(profile.email)}</p></div>
      </div>
      <dl class="kv" style="margin-top:1.6rem">
        <dt>Email</dt><dd>${escapeHtml(profile.email)}</dd>
        <dt>Phone</dt><dd>${escapeHtml(profile.phone || "Not added")}</dd>
        <dt>Country</dt><dd>${escapeHtml(profile.country || "Nigeria")}</dd>
        <dt>Wishlist</dt><dd>${plural(StorageService.getWishlist().length, "saved apartment")}</dd>
        <dt>Bookings</dt><dd>${plural(BookingService.getGuestBookings().length, "booking")} (including demo)</dd>
      </dl>
      <div style="display:flex;gap:.7rem;margin-top:1.8rem;flex-wrap:wrap">
        <a class="btn btn-primary" href="${pageUrl("edit-profile.html")}">Edit profile</a>
        <a class="btn btn-outline" href="${pageUrl("my-bookings.html")}">My bookings</a>
        <a class="btn btn-outline" href="${pageUrl("wishlist.html")}">Wishlist</a>
        <button class="btn btn-outline" id="logout-btn">Log out</button>
      </div>
      <hr style="border:none;border-top:1px solid var(--color-border);margin-block:1.6rem">
      <p class="form-note">Demo account stored only in this browser.
        <button class="text-link" data-reset-demo>Reset all demo data</button></p>
    </div>`;
    qs("#logout-btn").onclick = () => {
      StorageService.setLoggedIn(false);
      toast("Logged out.");
      setTimeout(() => location.href = "../index.html", 500);
    };
  }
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
  editForm.addEventListener("submit", e => {
    e.preventDefault();
    let ok = true;
    ok = setFieldError(qs("#edit-first"), isRequired(qs("#edit-first").value) ? "" : "Enter your first name") && ok;
    ok = setFieldError(qs("#edit-email"), isEmail(qs("#edit-email").value) ? "" : "Enter a valid email address") && ok;
    ok = setFieldError(qs("#edit-phone"),
      !qs("#edit-phone").value || isPhone(qs("#edit-phone").value) ? "" : "Enter a valid phone number") && ok;
    if (!ok) return;
    StorageService.saveProfile({ firstName: qs("#edit-first").value.trim(),
      lastName: qs("#edit-last").value.trim(), email: qs("#edit-email").value.trim(),
      phone: qs("#edit-phone").value.trim(), country: qs("#edit-country").value });
    toast("Profile updated (demo).");
    setTimeout(() => location.href = pageUrl("profile.html"), 600);
  });
}

/* My bookings */
const bookingsRoot = qs("#my-bookings-root");
if (bookingsRoot) {
  let tab = "upcoming";
  function render() {
    const today = todayISO();
    const all = BookingService.getGuestBookings();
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
    bookingsRoot.innerHTML = list.length ? list.map(b => {
      const a = ApartmentService.getById(b.apartmentId);
      const isStored = StorageService.getBookings().some(x => x.reference === b.reference);
      return `<article class="card booking-row" style="margin-bottom:1rem">
        ${a?.images?.[0] ? `<img src="${assetUrl(a.images[0].src)}" alt="${escapeHtml(a.images[0].alt)}" loading="lazy">` : `<div></div>`}
        <div>
          <div class="flex-between"><h3 style="font-size:1.1rem">${a ? escapeHtml(a.name) : "Apartment"}</h3>
          <span class="badge ${b.status === "cancelled" ? "" : "badge-success"}">${escapeHtml(b.status)}${b.demo ? " · demo" : ""}</span></div>
          <p class="small">Reference <strong>${escapeHtml(b.reference)}</strong> ·
            ${formatDate(b.checkIn)} → ${formatDate(b.checkOut)} · ${plural(b.nights, "night")}</p>
          <p class="price">${formatPrice(b.total)}</p>
        </div>
        <div style="display:grid;gap:.5rem">
          ${a ? `<a class="btn btn-outline btn-sm" href="${pageUrl("apartment-details.html")}?slug=${a.slug}">View apartment</a>` : ""}
          ${tab === "upcoming" && isStored ? `<button class="btn btn-outline btn-sm" data-cancel="${escapeHtml(b.reference)}">Cancel booking</button>` : ""}
        </div>
      </article>`;
    }).join("")
    : `<div class="empty-state"><h3>No ${tab} bookings</h3>
         <p>${tab === "upcoming" ? "When you book a stay, it will appear here." : "Nothing here yet."}</p>
         <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Explore apartments</a></div>`;
    qsa("[data-cancel]").forEach(btn => btn.onclick = async () => {
      const ok = await confirmModal({ title: "Cancel this booking?",
        message: `Booking ${btn.dataset.cancel} will be marked cancelled (demo).`,
        confirmText: "Yes, cancel it" });
      if (ok) { BookingService.cancel(btn.dataset.cancel); toast("Booking cancelled (demo)."); render(); }
    });
  }
  qsa("[data-booking-tab]").forEach(b => b.onclick = () => { tab = b.dataset.bookingTab; render(); });
  render();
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
