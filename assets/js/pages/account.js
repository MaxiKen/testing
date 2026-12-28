import { qs, qsa, escapeHtml, pageUrl, assetUrl, todayISO, getParam } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";
import { ApiService } from "../services/api-service.js";
import { ApartmentService } from "../services/apartment-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { formatPrice, formatDate, formatDateTime, plural } from "../utils/formatters.js";
import { isEmail, isPhone, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";
import { confirmModal } from "../components/modal.js";
import { installAppCardHTML, initInstallAppCard } from "../components/install-app.js";
import { apartmentsReady, onApartmentsChanged, refreshApartments } from "../data/apartments.js";
import { showLoading, showError } from "../components/data-state.js";
import { friendlyMessage } from "../utils/net.js";
import { onPage, onPageTeardown } from "../utils/page-scope.js";
import { SessionService } from "../services/session-service.js";
import { ActivityService } from "../services/activity-service.js";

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
    /* The session now belongs to the server; take its word for who we are. */
    const { user } = await ApiService.me();
    SessionService.setUser(user);
    ActivityService.login(user?.email || email);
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
  ok = setFieldError(qs("#reg-phone"), !phone || isPhone(phone) ? "" : "Enter a valid phone number") && ok;
  ok = setFieldError(qs("#reg-password"), password.length >= 8 ? "" : "Use at least 8 characters") && ok;
  if (!ok) return;

  const btn = registerForm.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    await ApiService.authSignUp(`${firstName} ${lastName}`.trim(), email, password);
    /* Ask the server who we are now, rather than assuming the sign-up response. */
    const { user } = await ApiService.me().catch(() => ({ user: null }));
    SessionService.setUser(user || { name: `${firstName} ${lastName}`.trim(), email, phone, country, role: "guest" });
    ActivityService.signup(email);
    toast("Account created.");
    setTimeout(() => { location.href = pageUrl("profile.html"); }, 500);
  } catch (err) {
    toast(err.message || "Could not create account.");
  } finally {
    if (btn) btn.disabled = false;
  }
});

/* Forgot password. The auth service owns the reset token and the email; we only
   ask it to send one and point the link back at our reset page. The reply is
   deliberately identical whether or not the address has an account, so this
   page cannot be used to find out who has signed up. */
const forgotForm = qs("#forgot-form");
forgotForm?.addEventListener("submit", async e => {
  e.preventDefault();
  const input = qs("#forgot-email");
  const email = input.value.trim();
  if (!setFieldError(input, isEmail(email) ? "" : "Enter a valid email address")) return;

  const box = qs("#forgot-result");
  const btn = forgotForm.querySelector('button[type="submit"]');
  const label = btn?.textContent || "Send reset link";
  if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
  box.innerHTML = "";

  try {
    await ApiService.authRequestPasswordReset(email, `${location.origin}${pageUrl("reset-password.html")}`);
    box.innerHTML = `<div class="notice">If <strong>${escapeHtml(email)}</strong> has an account, a reset link is on its way. Open the link on this device within an hour to choose a new password.</div>`;
    forgotForm.reset();
  } catch (err) {
    box.innerHTML = `<div class="notice notice-error">${escapeHtml(err.message || "We could not send the reset link. Please try again.")}</div>`;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
});

/* Reset password. /pages/reset-password.html?token=… from the email. */
const resetForm = qs("#reset-form");
if (resetForm) {
  const token = getParam("token");
  const box = qs("#reset-result");
  const submit = resetForm.querySelector('button[type="submit"]');
  if (!token) {
    resetForm.hidden = true;
    if (box) {
      box.innerHTML = `<div class="notice notice-error">This reset link is incomplete or has expired. <a class="text-link" href="${pageUrl("forgot-password.html")}">Request a new one</a>.</div>`;
    }
  }
  resetForm.addEventListener("submit", async e => {
    e.preventDefault();
    const password = qs("#reset-password").value;
    const confirm = qs("#reset-confirm").value;
    let ok = setFieldError(qs("#reset-password"), password.length >= 8 ? "" : "Use at least 8 characters");
    ok = setFieldError(qs("#reset-confirm"), password && confirm === password ? "" : "Passwords do not match") && ok;
    if (!ok) return;

    const label = submit?.textContent || "Save new password";
    if (submit) { submit.disabled = true; submit.textContent = "Saving…"; }
    if (box) box.innerHTML = "";
    try {
      await ApiService.authResetPassword(token, password);
      if (box) box.innerHTML = `<div class="notice">Password updated. You can log in with your new password now.</div>`;
      resetForm.reset();
      toast("Password updated.");
      setTimeout(() => { location.href = pageUrl("login.html"); }, 900);
    } catch (err) {
      if (box) {
        box.innerHTML = `<div class="notice notice-error">${escapeHtml(err.message || "That reset link is no longer valid.")} <a class="text-link" href="${pageUrl("forgot-password.html")}">Request a new one</a>.</div>`;
      }
      if (submit) { submit.disabled = false; submit.textContent = label; }
    }
  });
}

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
        <dt>Bookings</dt><dd data-bookings-count>—</dd>
      </dl>
      <div style="display:flex;gap:.7rem;margin-top:1.8rem;flex-wrap:wrap">
        ${isAdmin ? `<a class="btn btn-primary" data-no-spa href="${pageUrl("admin.html")}">Admin Dashboard</a>` : ""}
        <a class="btn ${isAdmin ? "btn-outline" : "btn-primary"}" href="${pageUrl("edit-profile.html")}">Edit profile</a>
        <a class="btn btn-outline" href="${pageUrl("my-bookings.html")}">My bookings</a>
        <a class="btn btn-outline" href="${pageUrl("wishlist.html")}">Wishlist</a>
        <button class="btn btn-outline" id="logout-btn">Log out</button>
      </div>
      <hr style="border:none;border-top:1px solid var(--color-border);margin-block:1.6rem">
      <p class="form-note">Your account is up to date.</p>
    </div>
    ${installAppCardHTML()}`;
    initInstallAppCard(profileRoot);
    fillBookingCount(profileRoot, profile.email);
    qs("#logout-btn").onclick = async () => {
      ActivityService.logout();
      try { await ApiService.authSignOut(); } catch {}
      SessionService.clear();
      toast("Logged out.");
      setTimeout(() => location.href = "../index.html", 500);
    };
  };

  const cached = StorageService.getProfile();
  if (cached) renderProfile(cached);

  ApiService.me().then(({ user }) => {
    if (!user) {
      SessionService.clear();
      profileRoot.innerHTML = `<div class="empty-state"><h3>You are not logged in</h3>
        <p>Log in to see your profile, bookings and wishlist.</p>
        <a class="btn btn-primary" href="${pageUrl("login.html")}">Log in</a></div>`;
      return;
    }
    const parts = (user.name || "").trim().split(/\s+/);
    const fresh = {
      firstName: parts[0] || user.email.split("@")[0],
      lastName: parts.slice(1).join(" "),
      email: user.email,
      phone: user.phone || "",
      country: user.country || "Nigeria",
      role: user.role || "guest",
    };
    SessionService.setUser(user);
    renderProfile(fresh);
  }).catch(() => {
    /* The request failed (offline / server down): say so instead of silently
       showing a cached profile as if it were current. */
    if (!cached) {
      profileRoot.innerHTML = `<div class="empty-state"><h3>We could not load your profile</h3>
        <p>Check your connection and reload the page.</p>
        <a class="btn btn-primary" href="${pageUrl("profile.html")}">Try again</a></div>`;
    }
  });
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

/* Change password (on Edit profile). Tries a direct change while signed in;
   if that is not available, emails a reset link to the account address instead
   — the same link the Forgot password page sends. */
const changePasswordForm = qs("#change-password-form");
if (changePasswordForm) {
  const cpBox = qs("#cp-result");
  const cpBtn = changePasswordForm.querySelector('button[type="submit"]');
  changePasswordForm.addEventListener("submit", async e => {
    e.preventDefault();
    const current = qs("#cp-current").value;
    const next = qs("#cp-new").value;
    const confirm = qs("#cp-confirm").value;
    let ok = setFieldError(qs("#cp-current"), current ? "" : "Enter your current password");
    ok = setFieldError(qs("#cp-new"), next.length >= 8 ? "" : "Use at least 8 characters") && ok;
    ok = setFieldError(qs("#cp-confirm"), next && confirm === next ? "" : "Passwords do not match") && ok;
    if (!ok) return;

    const label = cpBtn?.textContent || "Change password";
    if (cpBtn) { cpBtn.disabled = true; cpBtn.textContent = "Changing…"; }
    if (cpBox) cpBox.innerHTML = "";
    try {
      await ApiService.authChangePassword(current, next);
      changePasswordForm.reset();
      if (cpBox) cpBox.innerHTML = `<div class="notice">Password changed. Use your new password next time you sign in.</div>`;
      toast("Password changed.");
    } catch (err) {
      if (err.status === 404 || err.status === 405) {
        /* Direct change isn't available: email a reset link instead. */
        const email = qs("#edit-email")?.value.trim() || StorageService.getProfile()?.email || "";
        try {
          if (!email) throw new Error("no email");
          await ApiService.authRequestPasswordReset(email, `${location.origin}${pageUrl("reset-password.html")}`);
          changePasswordForm.reset();
          if (cpBox) cpBox.innerHTML = `<div class="notice">We've emailed a link to <strong>${escapeHtml(email)}</strong> — open it within an hour to choose your new password.</div>`;
          toast("Reset link sent.");
        } catch {
          if (cpBox) cpBox.innerHTML = `<div class="notice notice-error">We could not change your password right now. Please try again, or <a class="text-link" href="${pageUrl("forgot-password.html")}">reset it by email</a>.</div>`;
        }
      } else if (err.status === 400 || err.status === 401 || err.status === 403) {
        setFieldError(qs("#cp-current"), err.message && err.status < 500 ? err.message : "Incorrect current password — check it and try again.");
      } else {
        if (cpBox) cpBox.innerHTML = `<div class="notice notice-error">We could not change your password right now. Please try again in a moment.</div>`;
      }
    } finally {
      if (cpBtn) { cpBtn.disabled = false; cpBtn.textContent = label; }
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

  /* Every booking lives in Postgres. This used to merge in a copy kept in the
     browser, which could hold a status the server had already changed. */
  async function loadServerBookings() {
    const profile = StorageService.getProfile();
    const email = profile?.email || SessionService.current().user?.email || "";
    if (!email) return { rows: [], error: null, signedOut: true };
    try {
      const res = await ApiService.lookupBooking({ email });
      return { rows: (res.bookings || []).map(normalizeServerBooking), error: null, signedOut: false };
    } catch (err) {
      return { rows: [], error: err, signedOut: err?.status === 401 };
    }
  }

  function render() {
    const today = todayISO();
    const all = serverBookings;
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
      const mineOnServer = Boolean(b.fromServer && profileEmail
        && String(b.guest?.email || "").toLowerCase() === profileEmail);
      const canCancel = tab === "upcoming" && mineOnServer;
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

      if (!booking.fromServer || !email) {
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
        await ApiService.cancelBooking({ reference, email });
        serverBookings = serverBookings.map(b =>
          b.reference === reference ? { ...b, status: "cancelled" } : b);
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

  async function start() {
    showLoading(bookingsRoot, "Loading your bookings…");
    const result = await loadServerBookings();
    if (result.error && !result.signedOut) {
      showError(bookingsRoot, {
        title: "We could not load your bookings",
        message: friendlyMessage(result.error),
        onRetry: () => start(),
      });
      return;
    }
    bookingsRoot.removeAttribute("aria-busy");
    if (result.signedOut) {
      bookingsRoot.innerHTML = `<div class="empty-state"><h3>Sign in to see your bookings</h3>
        <p>Your stays, receipts and cancellations live in your account.</p>
        <a class="btn btn-primary" href="${pageUrl("login.html")}">Log in</a></div>`;
      return;
    }
    serverBookings = result.rows;
    render();
  }
  start();
}

/* The profile card says how many stays the guest has. That number can only come
   from the server, so it is filled in when it arrives (and left as "—" if it
   cannot be fetched, rather than showing a made-up zero). */
async function fillBookingCount(root, email) {
  const slot = root.querySelector("[data-bookings-count]");
  if (!slot || !email) return;
  try {
    const res = await ApiService.lookupBooking({ email });
    slot.textContent = plural((res.bookings || []).length, "booking");
  } catch {
    slot.textContent = "—";
  }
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

  /* Saved ids are useless without the apartments they point at, so wait for the
     shared request: "empty wishlist" is only true once the data has arrived. */
  async function start() {
    showLoading(wishlistRoot, "Loading your saved apartments…");
    const inventory = await apartmentsReady;
    if (!inventory.ok) {
      showError(wishlistRoot, {
        title: "We could not load your wishlist",
        message: friendlyMessage(inventory.error),
        onRetry: async () => {
          showLoading(wishlistRoot, "Loading your saved apartments…");
          const retry = await refreshApartments();
          if (!retry.ok) {
            showError(wishlistRoot, { title: "We could not load your wishlist", message: friendlyMessage(retry.error) });
            return;
          }
          render();
        },
      });
      return;
    }
    render();
    onPageTeardown(onApartmentsChanged(render));
  }

  onPage(document, "wishlist-changed", () => {
    if (wishlistRoot.querySelector(".property-grid, .empty-state")) render();
  });
  start();
}
