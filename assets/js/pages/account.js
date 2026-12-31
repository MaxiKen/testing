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

/* Role-based authentication powered by Neon Auth + Postgres user_profiles. */

/* Accounts are keyed by an email inside the auth provider. A guest who
   registers with only a WhatsApp number gets a placeholder account email
   like 2348100...@phone.mosphat.com.ng — never shown in the UI and never
   used for mail; their number is the contact that matters. */
const SYNTH_EMAIL_SUFFIX = "@phone.mosphat.com.ng";
const isSyntheticEmail = (e) => String(e || "").trim().toLowerCase().endsWith(SYNTH_EMAIL_SUFFIX);
const syntheticEmailForPhone = (e164) => `${String(e164 || "").replace(/\D/g, "")}${SYNTH_EMAIL_SUFFIX}`;

const loginForm = qs("#login-form");
if (loginForm) {
  const loginPhoneSelect = qs("#login-phone-country");
  const loginPhoneInput = qs("#login-phone");
  if (loginPhoneSelect && loginPhoneInput) {
    initPhoneInput({ select: loginPhoneSelect, input: loginPhoneInput, hint: qs("#login-phone-hint") });
  }
  let loginMode = "email";
  const setLoginMode = (mode) => {
    loginMode = mode;
    qs("#login-email-field").hidden = mode !== "email";
    qs("#login-phone-wrap").hidden = mode !== "phone";
    qs("#login-mode-email").className = `btn btn-sm ${mode === "email" ? "btn-primary" : "btn-outline"}`;
    qs("#login-mode-phone").className = `btn btn-sm ${mode === "phone" ? "btn-primary" : "btn-outline"}`;
    qs("#login-code-box").hidden = true;
  };
  qs("#login-mode-email")?.addEventListener("click", () => setLoginMode("email"));
  qs("#login-mode-phone")?.addEventListener("click", () => setLoginMode("phone"));

  const finishLogin = async (fallbackId) => {
    const { user } = await ApiService.me();
    SessionService.setUser(user);
    ActivityService.login(user?.email || fallbackId);
    toast(user.role === "admin" ? "Welcome back, Admin." : "Welcome back.");
    setTimeout(() => { location.href = pageUrl("profile.html"); }, 450);
  };

  /* WhatsApp code sign-in: fallback when phone + password is unavailable
     (plugin off, number not linked yet, or password forgotten). */
  let loginPhoneE164 = "";
  qs("#login-code-send")?.addEventListener("click", async () => {
    const status = qs("#login-code-status");
    if (!loginPhoneE164) return;
    if (status) status.textContent = "Sending your WhatsApp code…";
    try {
      await ApiService.phoneSendOtp(loginPhoneE164);
      if (status) status.textContent = "Code sent to your WhatsApp — it expires in a few minutes.";
      qs("#login-code-row").hidden = false;
    } catch (err) {
      if (status) status.textContent = err.message || "We could not send the WhatsApp code yet. Try email and password, or message us.";
    }
  });
  qs("#login-code-verify")?.addEventListener("click", async () => {
    const code = qs("#login-code")?.value.trim() || "";
    const errEl = qs("#login-code-error");
    if (!/^\d{6}$/.test(code)) { if (errEl) errEl.textContent = "Enter the 6-digit code we sent you."; return; }
    if (errEl) errEl.textContent = "";
    try {
      await ApiService.phoneVerify({ phoneNumber: loginPhoneE164, code });
      await finishLogin(loginPhoneE164);
    } catch (err) {
      if (errEl) errEl.textContent = err.message || "That code doesn't match. Check it and try again.";
    }
  });

  loginForm.addEventListener("submit", async e => {
    e.preventDefault();
    const password = qs("#login-password").value;
    const btn = loginForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      if (loginMode === "email") {
        const email = qs("#login-email").value.trim();
        let ok = setFieldError(qs("#login-email"), isEmail(email) ? "" : "Enter a valid email address");
        ok = setFieldError(qs("#login-password"), password.length >= 6 ? "" : "Password must be at least 6 characters") && ok;
        if (!ok) return;
        await ApiService.authSignIn(email, password);
        await finishLogin(email);
      } else {
        const parsed = loginPhoneSelect && loginPhoneInput
          ? readPhone(loginPhoneSelect, loginPhoneInput)
          : { valid: false, error: "Enter your WhatsApp number." };
        let ok = setFieldError(loginPhoneInput, parsed.valid ? "" : parsed.error || "Enter a valid WhatsApp number");
        ok = setFieldError(qs("#login-password"), password.length >= 6 ? "" : "Password must be at least 6 characters") && ok;
        if (!ok) return;
        loginPhoneE164 = parsed.e164;
        try {
          await ApiService.signInPhoneNumber(parsed.e164, password);
        } catch (err) {
          qs("#login-code-box").hidden = false;
          const status = qs("#login-code-status");
          if (status) status.textContent = "That didn't sign you in. We can WhatsApp you a one-time code instead — tap Send WhatsApp code.";
          toast(err.message || "Invalid phone number or password.");
          return;
        }
        await finishLogin(parsed.e164);
      }
    } catch (err) {
      toast(err.message || "Invalid email or password.");
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

const registerForm = qs("#register-form");
if (registerForm) {
  /* Registration: first/last name, password (twice) and at least one
     contact — email and/or WhatsApp number. No code is sent or checked at
     this stage; the contact is for sign-in/recovery (and booking updates
     if chosen later). Phone-only signups get a placeholder account email
     (see syntheticEmailForPhone) that the guest never sees. */
  const regPhoneSelect = qs("#reg-phone-country");
  const regPhoneInput = qs("#reg-phone");
  const regPhoneHint = qs("#reg-phone-hint");
  if (regPhoneSelect && regPhoneInput) {
    initPhoneInput({ select: regPhoneSelect, input: regPhoneInput, hint: regPhoneHint });
  }
  const regPreview = () => {
    if (!regPhoneInput) return { valid: false };
    const parsed = readPhone(regPhoneSelect, regPhoneInput);
    if (regPhoneHint) {
      regPhoneHint.textContent = parsed.valid
        ? `Saved as ${parsed.e164} — ${parsed.countryName}.`
        : "Type the number the way you dial it — we add the country code for you.";
    }
    return parsed;
  };
  regPhoneInput?.addEventListener("input", regPreview);
  registerForm.addEventListener("submit", async e => {
    e.preventDefault();
    let ok = true;
    const firstName = qs("#reg-first").value.trim();
    const lastName = qs("#reg-last").value.trim();
    const email = qs("#reg-email").value.trim();
    const password = qs("#reg-password").value;
    const password2 = qs("#reg-password2").value;

    ok = setFieldError(qs("#reg-first"), isRequired(firstName) ? "" : "Enter your first name") && ok;
    ok = setFieldError(qs("#reg-last"), isRequired(lastName) ? "" : "Enter your last name") && ok;
    const phoneParsed = regPreview();
    const hasPhoneInput = !!regPhoneInput?.value.trim();
    const hasEmailInput = email.length > 0;
    ok = setFieldError(qs("#reg-email"), !hasEmailInput && !hasPhoneInput
      ? "Add at least one — your email or WhatsApp number"
      : hasEmailInput && !isEmail(email) ? "Enter a valid email address" : "") && ok;
    ok = setFieldError(regPhoneInput, hasPhoneInput && !phoneParsed.valid ? phoneParsed.error || "Enter a valid WhatsApp number" : "") && ok;
    ok = setFieldError(qs("#reg-password"), password.length >= 8 ? "" : "Use at least 8 characters") && ok;
    ok = setFieldError(qs("#reg-password2"), password && password2 === password ? "" : "Passwords do not match") && ok;
    if (!ok) return;

    const btn = registerForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    try {
      const accountEmail = hasEmailInput ? email : syntheticEmailForPhone(phoneParsed.e164);
      await ApiService.authSignUp(`${firstName} ${lastName}`.trim(), accountEmail, password);
      /* Ask the server who we are now, rather than assuming the sign-up response. */
      const { user } = await ApiService.me().catch(() => ({ user: null }));
      SessionService.setUser(user || {
        name: `${firstName} ${lastName}`.trim(), email: accountEmail, role: "guest",
      });
      /* Best-effort: if the session isn't ready yet (email confirmation
         pending), the profile fills in on first sign-in. */
      try {
        const saved = await ApiService.saveMyProfile({
          name: `${firstName} ${lastName}`.trim(),
          ...(phoneParsed.valid ? { phone: phoneParsed.e164, country: phoneParsed.countryName, phoneDialCode: phoneParsed.dialCode } : {}),
        });
        if (saved.user) SessionService.setUser(saved.user);
      } catch {}
      ActivityService.signup(accountEmail);
      toast("Account created — welcome to Mosphat. You can add anything missing in your profile.");
      setTimeout(() => { location.href = pageUrl("profile.html"); }, 600);
    } catch (err) {
      toast(err.message || "Could not create account.");
      if (btn) btn.disabled = false;
    }
  });
}

/* Forgot password. The auth service owns the reset token and the email; we only
   ask it to send one and point the link back at our reset page. The reply is
   deliberately identical whether or not the address has an account, so this
   page cannot be used to find out who has signed up. */
const forgotForm = qs("#forgot-form");
if (forgotForm) {
  const forgotPhoneSelect = qs("#forgot-phone-country");
  const forgotPhoneInput = qs("#forgot-phone");
  if (forgotPhoneSelect && forgotPhoneInput) {
    initPhoneInput({ select: forgotPhoneSelect, input: forgotPhoneInput, hint: qs("#forgot-phone-hint") });
  }
  let forgotMode = "email";
  let forgotPhoneE164 = "";
  const setForgotMode = (mode) => {
    forgotMode = mode;
    qs("#forgot-email-field").hidden = mode !== "email";
    qs("#forgot-phone-wrap").hidden = mode !== "phone";
    qs("#forgot-mode-email").className = `btn btn-sm ${mode === "email" ? "btn-primary" : "btn-outline"}`;
    qs("#forgot-mode-phone").className = `btn btn-sm ${mode === "phone" ? "btn-primary" : "btn-outline"}`;
  };
  qs("#forgot-mode-email")?.addEventListener("click", () => setForgotMode("email"));
  qs("#forgot-mode-phone")?.addEventListener("click", () => setForgotMode("phone"));

  forgotForm.addEventListener("submit", async e => {
    e.preventDefault();
    const box = qs("#forgot-result");
    const btn = forgotForm.querySelector('button[type="submit"]');
    const label = btn?.textContent || "Continue";
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    box.innerHTML = "";
    try {
      if (forgotMode === "email") {
        const input = qs("#forgot-email");
        const email = input.value.trim();
        if (!setFieldError(input, isEmail(email) ? "" : "Enter a valid email address")) return;
        await ApiService.authRequestPasswordReset(email, `${location.origin}${pageUrl("reset-password.html")}`);
        box.innerHTML = `<div class="notice">If <strong>${escapeHtml(email)}</strong> has an account, a reset link is on its way. Open the link on this device within an hour to choose a new password.</div>`;
        forgotForm.reset();
        setForgotMode("email");
      } else {
        const parsed = forgotPhoneSelect && forgotPhoneInput
          ? readPhone(forgotPhoneSelect, forgotPhoneInput)
          : { valid: false, error: "Enter your WhatsApp number." };
        if (!setFieldError(forgotPhoneInput, parsed.valid ? "" : parsed.error || "Enter a valid WhatsApp number")) return;
        forgotPhoneE164 = parsed.e164;
        await ApiService.requestPhonePasswordReset(forgotPhoneE164);
        qs("#phone-reset-panel").hidden = false;
        qs("#forgot-phone-status").textContent = "Your WhatsApp code is on its way — enter it below with your new password. (It only arrives if this number is linked to an account for WhatsApp sign-in.)";
      }
    } catch (err) {
      box.innerHTML = `<div class="notice notice-error">${escapeHtml(err.message || "We could not send the recovery message. Please try again.")}</div>`;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  });

  qs("#phone-reset-btn")?.addEventListener("click", async () => {
    const status = qs("#forgot-phone-status");
    const code = qs("#forgot-code")?.value.trim() || "";
    const newPw = qs("#forgot-newpw")?.value || "";
    const newPw2 = qs("#forgot-newpw2")?.value || "";
    let ok = setFieldError(qs("#forgot-code"), /^\d{6}$/.test(code) ? "" : "Enter the 6-digit code from WhatsApp");
    ok = setFieldError(qs("#forgot-newpw"), newPw.length >= 8 ? "" : "Use at least 8 characters") && ok;
    ok = setFieldError(qs("#forgot-newpw2"), newPw && newPw2 === newPw ? "" : "Passwords do not match") && ok;
    if (!ok || !forgotPhoneE164) return;
    const btn = qs("#phone-reset-btn");
    if (btn) btn.disabled = true;
    try {
      await ApiService.resetPhonePassword({ phoneNumber: forgotPhoneE164, otp: code, newPassword: newPw });
      qs("#forgot-result").innerHTML = `<div class="notice">Password changed — log in with your new password.</div>`;
      qs("#phone-reset-panel").hidden = true;
      toast("Password changed.");
      setTimeout(() => { location.href = pageUrl("login.html"); }, 900);
    } catch (err) {
      if (status) status.textContent = err.message || "That code didn't work. Check it and try again — codes expire after a few minutes.";
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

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

/* How much of the guest's record is filled in: first name, last name,
   email and phone number. The notification channel always has a value
   (the admin default), so it is not graded. */
const PROFILE_FIELDS = [
  ["firstName", "first name"],
  ["lastName", "last name"],
  ["email", "email address"],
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
    const displayEmail = isSyntheticEmail(profile.email) ? "Not added" : profile.email;
    const isAdmin = profile.role === "admin";
    profileRoot.innerHTML = `<div class="card info-card">
      <div class="profile-head">
        <div class="avatar" aria-hidden="true">${escapeHtml(initials)}</div>
        <div>
          <div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap">
            <h2 style="font-size:1.7rem">${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</h2>
            ${isAdmin ? `<span class="badge badge-success">Admin</span>` : ""}
          </div>
          <p>${escapeHtml(displayEmail)}</p>
        </div>
      </div>
      <div style="margin-top:1.4rem">${completionHTML(profile)}</div>
      <dl class="kv" style="margin-top:1.6rem">
        <dt>Email</dt><dd>${escapeHtml(displayEmail)}${profile.emailVerified ? " ✓" : ""}</dd>
        <dt>Phone</dt><dd>${escapeHtml(profile.phone || "Not added")}${profile.phoneVerified ? " ✓" : ""}</dd>
        <dt>Country</dt><dd>${escapeHtml(profile.country || "Nigeria")}</dd>
        <dt>Booking updates</dt><dd>${profile.notificationPreference === "email" ? "Email" : "WhatsApp"}</dd>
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
    fillBookingCount(profileRoot, profile.email);
    fillCurrentStay(profileRoot, profile.email);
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
      email: qs("#edit-email")?.value || "",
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
      await ApiService.saveMyProfile({
        name: `${firstName} ${lastName}`.trim(),
        phone,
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

async function fillCurrentStay(root, email) {
  const slot = root.querySelector("[data-current-stay]");
  if (!slot) return;
  if (stayCountdownTimer) { clearInterval(stayCountdownTimer); stayCountdownTimer = null; }
  slot.innerHTML = "";
  if (!email) return;

  let bookings = [];
  try {
    const res = await ApiService.lookupBooking({ email });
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
