import { qs, qsa, escapeHtml, pageUrl, assetUrl, todayISO, getParam } from "../utils/helpers.js";
import { StorageService } from "../services/storage-service.js";
import { ApiService } from "../services/api-service.js";
import { ApartmentService } from "../services/apartment-service.js";
import { propertyGridHTML } from "../components/property-card.js";
import { formatPrice, formatDate, formatDateTime, plural } from "../utils/formatters.js";
import { isEmail, isRequired, setFieldError } from "../utils/validators.js";
import { initPhoneInput, initChannelPills, readPhone, prefillPhone } from "../components/phone-input.js";
import { CONFIG, onSettingsChanged } from "../config.js";
import { toast } from "../components/notifications.js";
import { confirmModal } from "../components/modal.js";
import { installAppCardHTML, initInstallAppCard } from "../components/install-app.js";
import { apartmentsReady, onApartmentsChanged, refreshApartments } from "../data/apartments.js";
import { showLoading, showError } from "../components/data-state.js";
import { friendlyMessage } from "../utils/net.js";
import { onPage, onPageTeardown } from "../utils/page-scope.js";
import { SessionService } from "../services/session-service.js";
import { ActivityService } from "../services/activity-service.js";

/* ---------- one page, one identity ----------

   A phone number is the account. The same form signs in and, when the number is
   new, creates the account — the server decides which, so the page never has to
   ask "are you a new or returning guest?" and there is no second page for
   either. The email address is gone from this flow entirely: recovery is a
   WhatsApp code, sent on this same page.

   Legacy accounts (made before this change, or by the owner in Admin) have no
   password yet; the server answers `needs_verification` and we open the code
   panel so the guest claims their own number instead of anyone guessing it. */

/* Accounts created before this change still carry a placeholder email like
   234810...@phone.mosphat.com.ng. Nothing shows it to a guest, but the profile
   page uses this to print "Not added" instead of the placeholder. */
const SYNTH_EMAIL_SUFFIX = "@phone.mosphat.com.ng";
const isSyntheticEmail = (e) => String(e || "").trim().toLowerCase().endsWith(SYNTH_EMAIL_SUFFIX);

const authForm = qs("#auth-form");
if (authForm) {
  const phoneSelect = qs("#auth-phone-country");
  const phoneInput = qs("#auth-phone");
  const nameInput = qs("#auth-name");
  const passwordInput = qs("#auth-password");
  const submitBtn = qs("#auth-submit");
  const errorBox = qs("#auth-error");
  const waStatus = qs("#auth-wa-status");
  const recoverPanel = qs("#auth-recover");
  const recoverStatus = qs("#auth-recover-status");
  const recoverFields = qs("#auth-recover-fields");
  const recoverResult = qs("#auth-recover-result");
  const staffPanel = qs("#auth-staff");

  let lastChecked = "";

  if (phoneSelect && phoneInput) {
    initPhoneInput({ select: phoneSelect, input: phoneInput, hint: qs("#auth-phone-hint") });
  }

  const showError = (message) => {
    if (!errorBox) return;
    errorBox.textContent = message || "";
    errorBox.hidden = !message;
  };

  const phoneNow = () => (phoneSelect && phoneInput
    ? readPhone(phoneSelect, phoneInput)
    : { valid: false, error: "Enter your WhatsApp number." });

  /* Ask the server whether the number is on WhatsApp. This is the one thing the
     official Meta API cannot answer, and it is why Sendchamp is the provider.
     It never decides whether the guest has an account — only whether a code can
     reach them — so it is safe to run on every pause in typing. */
  let checkTimer = null;
  const checkWhatsApp = (parsed) => {
    if (!waStatus) return;
    if (!parsed.valid) { waStatus.textContent = ""; return; }
    if (parsed.e164 === lastChecked) return;
    lastChecked = parsed.e164;
    waStatus.textContent = "Checking that number on WhatsApp…";
    waStatus.style.color = "";
    ApiService.checkWhatsAppNumber(parsed.e164)
      .then((res) => {
        if (!waStatus) return;
        if (res.onWhatsApp === true) {
          waStatus.textContent = "✓ This number is on WhatsApp — codes will arrive there.";
          waStatus.style.color = "var(--color-success, #1a7f42)";
        } else if (res.onWhatsApp === false) {
          waStatus.textContent = "This number doesn't appear to be on WhatsApp. You can still continue — we'll try SMS if you choose it later.";
          waStatus.style.color = "var(--color-warning, #a15c00)";
        } else {
          /* Unknown: say nothing rather than accuse a correct number. */
          waStatus.textContent = parsed.countryName ? `Saved as ${parsed.e164} — ${parsed.countryName}.` : "";
          waStatus.style.color = "";
        }
      })
      .catch(() => { waStatus.textContent = ""; });
  };

  phoneInput?.addEventListener("input", () => {
    clearTimeout(checkTimer);
    const parsed = phoneNow();
    if (parsed.valid) checkTimer = setTimeout(() => checkWhatsApp(parsed), 600);
    else if (waStatus) waStatus.textContent = "";
  });
  phoneSelect?.addEventListener("change", () => {
    const parsed = phoneNow();
    if (parsed.valid) checkWhatsApp(parsed);
  });

  /* After a successful sign-in: ask the server who we are, then go where the
     guest was headed. */
  const finish = async () => {
    try {
      const { user } = await ApiService.me();
      SessionService.setUser(user);
      ActivityService.login(user?.phone || user?.name || "guest");
      toast(user?.role === "admin" ? "Welcome back, Admin." : "You're signed in.");
    } catch {
      /* /api/me failing is not a failed sign-in: the cookie is already set. */
    }
    const next = getParam("next");
    const target = next && /^[a-z0-9-]+\.html/i.test(next) ? pageUrl(next) : pageUrl("profile.html");
    setTimeout(() => { location.href = target; }, 400);
  };

  authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError("");

    const parsed = phoneNow();
    const password = passwordInput?.value || "";
    let ok = setFieldError(phoneInput, parsed.valid ? "" : parsed.error || "Enter a valid WhatsApp number");
    ok = setFieldError(passwordInput, password.length >= 8 ? "" : "Use at least 8 characters") && ok;
    if (!ok) return;

    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Checking…"; }
    try {
      const result = await ApiService.signInOrCreate({
        phone: parsed.e164,
        password,
        name: nameInput?.value.trim() || undefined,
      });
      toast(result.created ? "Account created — welcome to Mosphat." : "Welcome back.");
      await finish();
    } catch (err) {
      if (err?.code === "name_required") {
        setFieldError(nameInput, "Add your name to create your account");
        showError("This number is new. Add your name and tap Continue again.");
        nameInput?.focus();
      } else if (err?.code === "needs_verification") {
        /* Claim the number with a WhatsApp code, so knowing a phone number is
           never enough to take over an account. */
        showError("");
        openRecover("This number was added before phone sign-in. We'll WhatsApp you a code to claim it.");
        qs("#auth-recover-send")?.click();
      } else {
        showError(err.message || "That didn't work. Check your details and try again.");
      }
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Continue"; }
    }
  });

  /* ---------- recovery, on the same page ---------- */

  const openRecover = (message) => {
    if (!recoverPanel) return;
    recoverPanel.hidden = false;
    if (message && recoverStatus) recoverStatus.textContent = message;
    recoverPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  qs("#auth-recover-toggle")?.addEventListener("click", (event) => {
    event.preventDefault();
    openRecover("");
  });

  qs("#auth-recover-send")?.addEventListener("click", async () => {
    const parsed = phoneNow();
    if (!setFieldError(phoneInput, parsed.valid ? "" : parsed.error || "Enter your WhatsApp number first")) return;
    const btn = qs("#auth-recover-send");
    if (btn) btn.disabled = true;
    if (recoverStatus) recoverStatus.textContent = "Sending your WhatsApp code…";
    if (recoverResult) recoverResult.innerHTML = "";
    try {
      const res = await ApiService.requestPasswordCode(parsed.e164);
      if (recoverFields) recoverFields.hidden = false;
      if (recoverStatus) {
        recoverStatus.textContent = res.sent === false
          ? "If that number has an account, a code is on its way. Enter it below."
          : `Code sent to ${res.phone || parsed.e164} on WhatsApp — it expires in ${res.expiresInMinutes || 10} minutes.`;
      }
      qs("#auth-code")?.focus();
    } catch (err) {
      if (recoverStatus) recoverStatus.textContent = err.message || "We could not send the code yet. Please try again.";
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  qs("#auth-recover-verify")?.addEventListener("click", async () => {
    const parsed = phoneNow();
    const code = qs("#auth-code")?.value.trim() || "";
    const newPassword = qs("#auth-newpw")?.value || "";
    let ok = setFieldError(qs("#auth-code"), /^\d{6}$/.test(code) ? "" : "Enter the 6-digit code from WhatsApp");
    ok = setFieldError(qs("#auth-newpw"), newPassword.length >= 8 ? "" : "Use at least 8 characters") && ok;
    if (!ok) return;

    const btn = qs("#auth-recover-verify");
    if (btn) btn.disabled = true;
    if (recoverResult) recoverResult.innerHTML = "";
    try {
      await ApiService.verifyPasswordCode({ phone: parsed.e164, code, password: newPassword });
      if (recoverResult) recoverResult.innerHTML = `<div class="notice">Password set — you're signed in.</div>`;
      await finish();
    } catch (err) {
      setFieldError(qs("#auth-code"), err.message || "That code didn't work. Check it and try again.");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  /* ---------- staff sign-in (the owner's own admin account) ---------- */
  qs("#auth-staff-toggle")?.addEventListener("click", (event) => {
    event.preventDefault();
    if (staffPanel) staffPanel.hidden = !staffPanel.hidden;
    if (staffPanel && !staffPanel.hidden) qs("#staff-email")?.focus();
  });

  const staffForm = qs("#staff-form");
  if (staffForm) {
    staffForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const email = qs("#staff-email")?.value.trim() || "";
      const password = qs("#staff-password")?.value || "";
      let ok = setFieldError(qs("#staff-email"), isEmail(email) ? "" : "Enter your staff email");
      ok = setFieldError(qs("#staff-password"), password.length >= 6 ? "" : "Enter your password") && ok;
      if (!ok) return;
      const btn = staffForm.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await ApiService.authSignIn(email, password);
        await finish();
      } catch (err) {
        toast(err.message || "That email and password don't match.");
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
}

/* How much of the guest's record is filled in: first name, last name and the
   phone number that signs them in. The email is optional (receipts only), so
   grading it would nag every guest for something they do not need. */
const PROFILE_FIELDS = [
  ["firstName", "first name"],
  ["lastName", "last name"],
  ["phone", "phone number"],
];
function profileCompletion(p = {}) {
  const missing = PROFILE_FIELDS.filter(([key]) => !String(p[key] || "").trim()).map(([, label]) => label);
  const filled = PROFILE_FIELDS.length - missing.length;
  return { percent: Math.round((filled / PROFILE_FIELDS.length) * 100), missing };
}
function completionHTML(p) {
  const { percent, missing } = profileCompletion(p);
  return `<div class="completion" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="Profile ${percent}% complete">
    <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:.4rem">
      <strong>Your profile is ${percent}% complete</strong>
      <span class="small muted">${missing.length ? `Still to add: ${missing.join(" · ")}` : "All record details added ✓"}</span>
    </div>
    <div class="completion-track"><div class="completion-fill" style="width:${percent}%"></div></div>
  </div>`;
}

/* Profile */
const profileRoot = qs("#profile-root");
if (profileRoot) {
  const renderProfile = (profile) => {
    const initials = `${profile.firstName?.[0] || ""}${profile.lastName?.[0] || ""}`.toUpperCase() || "G";
    /* The phone number is the account. The email is a receipts address and may
       simply not exist — placeholder addresses from older accounts are never
       shown to a guest. */
    const displayEmail = !profile.email || isSyntheticEmail(profile.email) ? "Not added" : profile.email;
    const displayPhone = profile.phone || "Not added";
    const isAdmin = profile.role === "admin";
    profileRoot.innerHTML = `<div class="card info-card">
      <div class="profile-head">
        <div class="avatar" aria-hidden="true">${escapeHtml(initials)}</div>
        <div>
          <div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap">
            <h2 style="font-size:1.7rem">${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</h2>
            ${isAdmin ? `<span class="badge badge-success">Admin</span>` : ""}
          </div>
          <p>${escapeHtml(displayPhone)}${profile.phoneVerified ? " ✓" : ""}</p>
        </div>
      </div>
      <div style="margin-top:1.4rem">${completionHTML(profile)}</div>
      <dl class="kv" style="margin-top:1.6rem">
        <dt>Phone (sign-in)</dt><dd>${escapeHtml(displayPhone)}${profile.phoneVerified ? " ✓" : ""}</dd>
        <dt>Email (receipts)</dt><dd>${escapeHtml(displayEmail)}${profile.emailVerified ? " ✓" : ""}</dd>
        <dt>Country</dt><dd>${escapeHtml(profile.country || "Nigeria")}</dd>
        <dt>Booking updates</dt><dd>${profile.notificationPreference === "email" ? "Email" : profile.notificationPreference === "sms" ? "SMS" : "WhatsApp"}</dd>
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
    <div data-current-stay></div>
    ${installAppCardHTML()}`;
    initInstallAppCard(profileRoot);
    fillBookingCount(profileRoot);
    fillCurrentStay(profileRoot);
    qs("#logout-btn").onclick = async () => {
      ActivityService.logout();
      try { await ApiService.signOut(); } catch {}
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
      firstName: parts[0] || user.phone || "Guest",
      lastName: parts.slice(1).join(" "),
      email: user.email,
      phone: user.phone || "",
      country: user.country || "Nigeria",
      notificationPreference: user.notificationPreference || "whatsapp",
      phoneVerified: Boolean(user.phoneVerified),
      emailVerified: Boolean(user.emailVerified),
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
  const editPhoneSelect = qs("#edit-phone-country");
  const editPhoneInput = qs("#edit-phone");
  const editPhoneHint = qs("#edit-phone-hint");
  initPhoneInput({ select: editPhoneSelect, input: editPhoneInput, hint: editPhoneHint });

  qs("#edit-first").value = profile.firstName || "";
  qs("#edit-last").value = profile.lastName || "";
  qs("#edit-email").value = isSyntheticEmail(profile.email) ? "" : (profile.email || "");
  if (isSyntheticEmail(profile.email)) {
    const note = qs("#edit-email-note");
    if (note) note.textContent = "No email on this account — recovery works through your WhatsApp number. Message us if you need an email added.";
  }
  prefillPhone(editPhoneSelect, editPhoneInput, { phone: profile.phone || "", country: profile.country || "Nigeria" });
  const editPreference = profile.notificationPreference === "email" ? "email"
    : profile.notificationPreference === "whatsapp" ? "whatsapp"
      : (CONFIG.defaultNotificationChannel === "email" ? "email" : "whatsapp");

  const verifiedNote = qs("#edit-verified-note");
  const editChannelRadios = qsa('input[name="edit-notification"]');
  const readEditChannel = () => editChannelRadios.find(r => r.checked)?.value || "whatsapp";
  const refreshVerifiedNote = () => {
    if (!verifiedNote) return;
    const pref = readEditChannel();
    const verified = pref === "email" ? profile.emailVerified : profile.phoneVerified;
    verifiedNote.textContent = verified
      ? `Your ${pref === "email" ? "email" : "phone"} is verified ✓ — you only verify once. We'll ask again only if you change it.`
      : `Your ${pref === "email" ? "email" : "phone"} isn't verified yet — you'll confirm it with a 6-digit code during booking (ID & verification step), which also switches on sign-in and recovery with it. Once verified, you won't need to do it again.`;
  };
  const editChannel = initChannelPills({
    radios: editChannelRadios,
    hint: qs("#edit-notif-hint"),
    onChange: refreshVerifiedNote,
  });
  editChannel.setValue(editPreference);
  refreshVerifiedNote();
  /* No saved preference yet? Follow the admin's default when settings land. */
  if (!profile.notificationPreference) {
    onSettingsChanged((cfg) => editChannel.applyDefault(cfg.defaultNotificationChannel));
  }

  const editPreview = () => {
    const parsed = readPhone(editPhoneSelect, editPhoneInput);
    if (editPhoneHint) {
      editPhoneHint.textContent = parsed.valid
        ? `Saved as ${parsed.e164} — ${parsed.countryName}.`
        : "Type the number the way you dial it — we add the country code for you.";
    }
    return parsed;
  };
  editPhoneInput?.addEventListener("input", editPreview);
  editPhoneSelect?.addEventListener("change", editPreview);
  if (editPhoneInput?.value) editPreview();

  /* Live completion bar: grades the same four record fields as the profile page. */
  const editCompletion = qs("#edit-completion");
  const refreshEditCompletion = () => {
    if (!editCompletion) return;
    const parsedNow = readPhone(editPhoneSelect, editPhoneInput);
    editCompletion.innerHTML = completionHTML({
      firstName: qs("#edit-first")?.value || "",
      lastName: qs("#edit-last")?.value || "",
      phone: parsedNow.valid ? parsedNow.e164 : "",
    });
  };
  ["#edit-first", "#edit-last"].forEach(sel => qs(sel)?.addEventListener("input", refreshEditCompletion));
  editPhoneInput?.addEventListener("input", refreshEditCompletion);
  refreshEditCompletion();

  editForm.addEventListener("submit", async e => {
    e.preventDefault();
    let ok = true;
    ok = setFieldError(qs("#edit-first"), isRequired(qs("#edit-first").value) ? "" : "Enter your first name") && ok;
    ok = setFieldError(qs("#edit-email"), !qs("#edit-email").value.trim() || isEmail(qs("#edit-email").value) ? "" : "Enter a valid email address") && ok;
    const phoneParsed = editPreview();
    ok = setFieldError(editPhoneInput,
      !editPhoneInput.value.trim() || phoneParsed.valid ? "" : phoneParsed.error || "Enter a valid phone number") && ok;
    if (!ok) return;

    const firstName = qs("#edit-first").value.trim();
    const lastName = qs("#edit-last").value.trim();
    const email = qs("#edit-email").value.trim();
    const phone = phoneParsed.valid ? phoneParsed.e164 : "";
    const country = phoneParsed.countryName;
    const notificationPreference = editChannel.read();
    const saveBtn = editForm.querySelector('button[type="submit"]');
    const originalText = saveBtn?.textContent || "Save changes";
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving…"; }

    try {
      /* Save to Postgres first, then mirror it locally. */
      const saved = await ApiService.saveMyProfile({
        name: `${firstName} ${lastName}`.trim(),
        phone,
        email,
        country,
        phoneDialCode: phoneParsed.dialCode,
        notificationPreference,
      });
      const mergedProfile = {
        ...(StorageService.getProfile() || {}),
        firstName, lastName, email, phone, country,
        notificationPreference,
      };
      /* ID belongs to bookings only — never carry it on the profile. */
      delete mergedProfile.idType;
      delete mergedProfile.idNumber;
      StorageService.saveProfile(mergedProfile);
      if (saved?.user) SessionService.setUser(saved.user);
      /* Changing the sign-in number clears the password on purpose: the new
         number has to be claimed with a WhatsApp code before it can sign in. */
      if (saved?.needsPhoneClaim) {
        toast("Number saved. Send yourself a WhatsApp code to set a password for it.");
        setTimeout(() => { location.href = pageUrl("login.html"); }, 900);
        return;
      }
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
      await ApiService.changePassword(current, next);
      changePasswordForm.reset();
      if (cpBox) cpBox.innerHTML = `<div class="notice">Password changed. Use your new password next time you sign in.</div>`;
      toast("Password changed.");
    } catch (err) {
      if (err?.code === "needs_verification") {
        /* No password on this account yet: claim the number with a code. */
        if (cpBox) {
          cpBox.innerHTML = `<div class="notice">This account has no password yet. <a class="text-link" href="${pageUrl("login.html")}">Send yourself a WhatsApp code</a> to set one.</div>`;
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
    /* The session is the identity now: /api/bookings?mine=1 returns this
       account's bookings and nothing else, whatever it is signed in with. */
    try {
      const res = await ApiService.myBookings();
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
      const mineOnServer = Boolean(b.fromServer);
      const canCancel = tab === "upcoming" && mineOnServer;
      return `<article class="card booking-row" style="margin-bottom:1rem">
        ${a?.images?.[0] ? `<img src="${assetUrl(a.images[0].src)}" alt="${escapeHtml(a.images[0].alt)}" loading="lazy">` : `<div></div>`}
        <div>
          <div class="flex-between"><h3 style="font-size:1.1rem">${a ? escapeHtml(a.name) : "Apartment"}</h3>
          <span class="badge ${b.status === "cancelled" ? "" : "badge-success"}">${escapeHtml(b.status)}</span></div>
          <p class="small">Reference <strong>${escapeHtml(b.reference)}</strong> ·
            ${formatDate(b.checkIn)} → ${formatDate(b.checkOut)}${b.nights ? ` · ${plural(b.nights, "night")}` : ""}</p>
          ${b.status !== "cancelled" ? `<p class="small muted">Check-in from 2:00 PM · Check-out by 12:00 PM</p>` : ""}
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
      const phone = String(booking.guest?.phone || StorageService.getProfile()?.phone || "").trim();

      if (!booking.fromServer) {
        toast("Sign in to cancel your booking, or message us on WhatsApp and we'll do it for you.");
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
        await ApiService.cancelBooking({ reference, phone });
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
async function fillBookingCount(root) {
  const slot = root.querySelector("[data-bookings-count]");
  if (!slot) return;
  try {
    const res = await ApiService.myBookings();
    slot.textContent = plural((res.bookings || []).length, "booking");
  } catch {
    slot.textContent = "—";
  }
}

/* ---------- Present stay: countdown card on the profile ---------- */
/* Abuja (Africa/Lagos) is UTC+1 all year, so local wall-clock targets are
   exact UTC offsets: check-in 2:00 PM Lagos = 13:00 UTC, check-out
   12:00 PM Lagos = 11:00 UTC. */
let stayCountdownTimer = null;

const lagosTodayStr = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const lagosToUtcMs = (isoDate, hourLocal) => {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  return Date.UTC(y, m - 1, d, hourLocal - 1, 0, 0);
};
const countdownText = (targetMs) => {
  const totalMins = Math.max(0, Math.floor((targetMs - Date.now()) / 60000));
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
};

async function fillCurrentStay(root) {
  const slot = root.querySelector("[data-current-stay]");
  if (!slot) return;
  if (stayCountdownTimer) { clearInterval(stayCountdownTimer); stayCountdownTimer = null; }
  slot.innerHTML = "";

  let bookings = [];
  try {
    const res = await ApiService.myBookings();
    bookings = res.bookings || [];
  } catch {
    return;
  }

  const today = lagosTodayStr();
  const running = bookings
    .filter(b => ["confirmed", "checked_in"].includes(String(b.status || ""))
      && String(b.check_in || "").slice(0, 10) <= today
      && today <= String(b.check_out || "").slice(0, 10))
    .sort((a, b) => String(a.check_in).localeCompare(String(b.check_in)))[0];
  if (!running) return;

  const checkIn = String(running.check_in || "").slice(0, 10);
  const checkOut = String(running.check_out || "").slice(0, 10);
  const apartment = ApartmentService.getById(running.apartment_id);
  const adminWhatsapp = String(CONFIG.whatsapp || "").replace(/\D/g, "");
  const checkInMs = lagosToUtcMs(checkIn, 14);
  const checkOutMs = lagosToUtcMs(checkOut, 12);
  const arrivingToday = checkIn === today && Date.now() < checkInMs;

  slot.innerHTML = `<section class="card" style="margin-top:1.6rem" aria-label="Your current stay">
    <div class="flex-between" style="align-items:flex-start;gap:1rem;flex-wrap:wrap">
      <div>
        <p class="small muted" style="text-transform:uppercase;letter-spacing:.08em">${arrivingToday ? "Arriving today" : "You're staying with us"}</p>
        <h2 style="font-size:1.5rem;margin-top:.3rem">${apartment ? escapeHtml(apartment.name) : "Mosphat Luxury Apartment"}</h2>
        <p class="small" style="margin-top:.4rem">Booking <strong>${escapeHtml(running.reference || "")}</strong> · ${formatDate(checkIn)} → ${formatDate(checkOut)}${running.guests ? ` · ${plural(Number(running.guests), "guest")}` : ""}</p>
        <p class="small" style="margin-top:.3rem">Check-in <strong>from 2:00 PM</strong> · Check-out <strong>by 12:00 PM</strong></p>
      </div>
      <div style="text-align:right">
        <p class="small muted" data-stay-countdown-label>${arrivingToday ? "Check-in opens in" : "Check-out in"}</p>
        <p style="font-size:1.6rem;font-weight:700" data-stay-countdown>—</p>
        <p class="small muted">${arrivingToday ? `${formatDate(checkIn)} · 2:00 PM` : `${formatDate(checkOut)} · 12:00 PM`}</p>
      </div>
    </div>
    <div style="display:flex;gap:.7rem;margin-top:1.3rem;flex-wrap:wrap">
      ${adminWhatsapp ? `<a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/${adminWhatsapp}?text=${encodeURIComponent(`Hello Mosphat, I'm staying with you (booking ${running.reference || ""}).`)}">Message us on WhatsApp</a>` : ""}
      <a class="btn btn-outline" href="${pageUrl("booking-success.html")}?ref=${encodeURIComponent(running.reference || "")}">View receipt</a>
      ${apartment ? `<a class="btn btn-outline" href="${pageUrl("apartment-details.html")}?slug=${escapeHtml(apartment.slug)}">View apartment</a>` : ""}
      <a class="btn btn-outline" href="${pageUrl("my-bookings.html")}">My bookings</a>
    </div>
  </section>`;

  const tick = () => {
    const el = slot.querySelector("[data-stay-countdown]");
    const label = slot.querySelector("[data-stay-countdown-label]");
    if (!el) return;
    if (arrivingToday && Date.now() < checkInMs) {
      el.textContent = countdownText(checkInMs);
    } else {
      if (label && arrivingToday) label.textContent = "Check-out in";
      el.textContent = countdownText(checkOutMs);
      if (Date.now() >= checkOutMs && stayCountdownTimer) {
        clearInterval(stayCountdownTimer);
        stayCountdownTimer = null;
      }
    }
  };
  tick();
  stayCountdownTimer = setInterval(tick, 30000);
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
