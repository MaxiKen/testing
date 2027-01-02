import { qs, qsa, escapeHtml, getParam, pageUrl, assetUrl, todayISO, nightsBetween } from "../utils/helpers.js";
import { CONFIG, onSettingsChanged } from "../config.js";
import { ApartmentService } from "../services/apartment-service.js";
import { AvailabilityService } from "../services/availability-service.js";
import { ApiService } from "../services/api-service.js";
import { StorageService } from "../services/storage-service.js";
import { SessionService } from "../services/session-service.js";
import { formatPrice, formatDate, formatDateTime, plural } from "../utils/formatters.js";
import { isEmail, isRequired, setFieldError } from "../utils/validators.js";
import { initPhoneInput, initGovId, initChannelPills, readPhone, readGovId, prefillPhone } from "../components/phone-input.js";
import { toast } from "../components/notifications.js";
import { apartmentsReady } from "../data/apartments.js";
import { showError } from "../components/data-state.js";
import { friendlyMessage } from "../utils/net.js";

/* ---------- Booking journey ---------- */
const form = qs("#booking-form");
if (form) {
  /* Phone-only accounts carry a placeholder account email (suffix below)
     — never shown in the UI and never used for mail. */
  const SYNTH_EMAIL_SUFFIX = "@phone.mosphat.com.ng";
  const isSynthEmail = (e) => String(e || "").trim().toLowerCase().endsWith(SYNTH_EMAIL_SUFFIX);
  /* The whole journey reads the live apartment list, so wait for the shared
     /api/apartments request — bounded — and say so while it is in flight. A
     failed request gets a real "try again" instead of an empty dropdown. */
  const loadingNote = document.createElement("p");
  loadingNote.className = "small muted";
  loadingNote.setAttribute("role", "status");
  loadingNote.textContent = "Loading apartments…";
  const instrument = form.querySelector(".steps");
  if (instrument) instrument.after(loadingNote); else form.prepend(loadingNote);

  const inventory = await apartmentsReady;
  loadingNote.remove();

  if (!inventory.ok) {
    /* Offer the same request once more without losing the page; the reload is
       only the last resort when the retry itself fails. */
    showError(form, {
      title: "We could not load the apartments",
      message: friendlyMessage(inventory.error),
      retryLabel: "Try again",
      onRetry: () => location.reload(),
    });
  } else if (!ApartmentService.getAll().length) {
    /* An empty list is not a failure — but a form with nothing to book is a
       dead end, so say so and point at the people who can help. */
    showError(form, {
      title: "Nothing is bookable right now",
      message: "Our apartments are being updated. Message us and we will help you find dates.",
    });
  } else {
    const apartments = ApartmentService.getAll();
    const select = qs("#bk-apartment");
    select.innerHTML = apartments.map(a =>
      `<option value="${a.slug}">${escapeHtml(a.name)} — ${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</option>`).join("");
    if (getParam("slug")) select.value = getParam("slug");
    qs("#bk-checkin").value = getParam("checkIn");
    qs("#bk-checkout").value = getParam("checkOut");
    qs("#bk-checkin").min = todayISO(); qs("#bk-checkout").min = todayISO();
    const guests = +getParam("guests") || 2;
    qs("#bk-adults").value = Math.max(1, guests);

    /* Phone (every country + dial code, trunk-0 aware), one government ID,
       and the notification channel — shared with registration/edit-profile
       and checked with the same rules the server uses. */
    const guestPhoneSelect = qs("#guest-phone-country");
    const guestPhoneInput = qs("#guest-phone");
    const guestPhoneHint = qs("#guest-phone-hint");
    initPhoneInput({ select: guestPhoneSelect, input: guestPhoneInput, hint: guestPhoneHint });
    const guestIdSelect = qs("#guest-id-type");
    initGovId({ select: guestIdSelect, input: qs("#guest-id-number"), hint: qs("#guest-id-hint") });
    const guestPreview = () => {
      const parsed = readPhone(guestPhoneSelect, guestPhoneInput);
      if (guestPhoneHint) {
        guestPhoneHint.textContent = parsed.valid
          ? `Saved as ${parsed.e164} — ${parsed.countryName}.`
          : "Type the number the way you dial it — we add the country code for you.";
      }
      return parsed;
    };
    guestPhoneInput?.addEventListener("input", guestPreview);
    guestPhoneSelect?.addEventListener("change", guestPreview);
    /* ID & verification (step 3): confirm ownership of the chosen contact
       with a 6-digit code. Verification is once per contact — if the profile
       already shows this channel verified, the badge says so and no code is
       asked for. Codes need a signed-in account (the destination comes from
       the profile), so guests see a note instead; their account is created
       at payment and they confirm on their next booking. Declared before the
       channel pills initialise because their onChange fires immediately. */
    const bkOtpStatus = qs("#bk-otp-status");
    const bkOtpVerifiedBox = qs("#bk-otp-verified");
    const bkOtpBox = qs("#bk-otp-box");
    const bkGuestNote = qs("#bk-guest-verify-note");
    let bkVerifiedHere = false;
    let bkOtpMode = "ours";
    let bkOtpPhone = "";
    const bkPreferenceNow = () => qsa('input[name="guest-notification"]').find(r => r.checked)?.value || "whatsapp";
    function bkContactVerified() {
      if (bkVerifiedHere) return true;
      const p = StorageService.getProfile() || {};
      return bkPreferenceNow() === "email" ? Boolean(p.emailVerified) : Boolean(p.phoneVerified);
    }
    function refreshBkOtp() {
      const signedIn = SessionService.isSignedIn();
      const verified = bkContactVerified();
      if (bkOtpVerifiedBox) {
        bkOtpVerifiedBox.hidden = !verified;
        const ch = bkOtpVerifiedBox.querySelector("#bk-otp-verified-channel");
        if (ch) ch.textContent = bkPreferenceNow() === "email" ? "email" : "phone number";
      }
      if (bkOtpBox) bkOtpBox.hidden = !signedIn || verified;
      if (bkGuestNote) bkGuestNote.hidden = signedIn || verified;
      if (bkOtpStatus && signedIn && !verified) {
        bkOtpStatus.textContent = bkPreferenceNow() === "email"
          ? "We'll send a 6-digit code to your account email to confirm it's yours."
          : "We'll WhatsApp a code to your number to confirm it's yours — that also switches on WhatsApp sign-in and password recovery for this account.";
      }
    }
    qs("#bk-otp-send")?.addEventListener("click", async () => {
      const channel = bkPreferenceNow();
      if (!bkOtpStatus) return;
      bkOtpStatus.textContent = "Sending…";
      try {
        if (channel === "whatsapp" && SessionService.isSignedIn()) {
          const parsedNow = readPhone(guestPhoneSelect, guestPhoneInput);
          if (!parsedNow.valid) {
            bkOtpStatus.textContent = parsedNow.error || "Add a valid phone number above first.";
            return;
          }
          bkOtpPhone = parsedNow.e164;
          /* WhatsApp codes go to the profile number. If this booking is the
             first time the guest adds one, save it to the profile first. */
          if (parsedNow.e164 !== (StorageService.getProfile()?.phone || "")) {
            const saved = await ApiService.saveMyProfile({
              phone: parsedNow.e164, country: parsedNow.countryName, phoneDialCode: parsedNow.dialCode,
            });
            if (saved.user) SessionService.setUser(saved.user);
          }
          /* Prefer Neon's phone flow: verifying links the number to the
             account for WhatsApp sign-in/recovery. If the plugin is not
             switched on yet, fall back to our own OTP delivery. */
          try {
            await ApiService.phoneSendOtp(parsedNow.e164);
            bkOtpMode = "neon";
            bkOtpStatus.textContent = `Code sent to ${parsedNow.e164} on WhatsApp — it expires in a few minutes.`;
            return;
          } catch {
            bkOtpMode = "ours";
          }
        } else {
          bkOtpMode = "ours";
        }
        const res = await ApiService.requestOtp({ channel });
        bkOtpStatus.textContent = `Code sent to ${res.destinationMasked || "your contact"} — expires in ${res.expiresInMinutes || 10} minutes.`;
      } catch (err) {
        bkOtpStatus.textContent = err.message || "We could not send the code yet — you can continue this booking and we'll check again next time.";
      }
    });
    qs("#bk-otp-verify")?.addEventListener("click", async () => {
      const code = qs("#bk-otp-code")?.value.trim() || "";
      const errEl = qs("#bk-otp-error");
      if (!/^\d{6}$/.test(code)) { if (errEl) errEl.textContent = "Enter the 6-digit code we sent you."; return; }
      if (errEl) errEl.textContent = "";
      try {
        if (bkOtpMode === "neon" && bkPreferenceNow() === "whatsapp") {
          await ApiService.phoneVerify({ phoneNumber: bkOtpPhone, code, updatePhoneNumber: true });
          /* Mirror the confirmation onto our profile record. */
          try {
            const saved = await ApiService.saveMyProfile({ phoneLinked: true });
            if (saved.user) SessionService.setUser(saved.user);
          } catch {}
        } else {
          const { user } = await ApiService.verifyOtp({ channel: bkPreferenceNow(), code });
          if (user) SessionService.setUser(user);
        }
        bkVerifiedHere = true;
        refreshBkOtp();
        toast("Contact verified.");
      } catch (err) {
        if (errEl) errEl.textContent = err.message || "That code doesn't match. Check it and try again.";
      }
    });
    refreshBkOtp();

    const guestChannel = initChannelPills({
      radios: qsa('input[name="guest-notification"]'),
      hint: qs("#guest-notif-hint"),
      onChange: () => refreshBkOtp(),
    });
    const readGuestPreference = guestChannel.read;

    const profile = StorageService.getProfile();
    if (profile?.email) {
      /* Guest details come from the profile and are locked during booking;
         the note on step 2 points at Edit profile. Step-3 contact details
         follow the same rule — shown from the profile, with the phone
         editable only when the profile has none yet. The government ID is
         never prefilled: it is entered fresh on step 3 and recorded only
         on the booking itself. */
      qs("#guest-first").value = profile.firstName || "";
      qs("#guest-last").value = profile.lastName || "";
      qs("#guest-first").readOnly = true;
      qs("#guest-last").readOnly = true;
      qs("#guest-profile-note").hidden = false;
      if (!isSynthEmail(profile.email)) {
        qs("#guest-email").value = profile.email || "";
        qs("#guest-email").readOnly = true;
      }
      prefillPhone(guestPhoneSelect, guestPhoneInput, { phone: profile.phone || "", country: profile.country || "Nigeria" });
      if (profile.phone) {
        guestPhoneInput.readOnly = true;
        guestPhoneSelect.disabled = true;
      }
      if (profile.notificationPreference === "email" || profile.notificationPreference === "whatsapp") {
        guestChannel.setValue(profile.notificationPreference);
      }
      guestPreview();
    }
    /* No saved preference? Follow the admin's default channel until touched. */
    if (!profile?.notificationPreference) {
      onSettingsChanged((cfg) => guestChannel.applyDefault(cfg.defaultNotificationChannel));
    }

    const current = () => ApartmentService.getBySlug(select.value) || apartments[0];
    function renderSummary() {
      const a = current(); if (!a) return;
      const checkIn = qs("#bk-checkin").value, checkOut = qs("#bk-checkout").value;
      const nights = checkIn && checkOut ? Math.max(nightsBetween(checkIn, checkOut), 0) : 0;
      const q = ApartmentService.quote(a, nights);
      const adults = +qs("#bk-adults").value || 0, children = +qs("#bk-children").value || 0;
      qs("#booking-summary").innerHTML = `
        ${a.images?.[0] ? `<img src="${assetUrl(a.images[0].src)}" alt="${escapeHtml(a.images[0].alt)}">` : ""}
        <div class="summary-body">
          <div><h3 style="font-size:1.15rem">${escapeHtml(a.name)}</h3>
          <p class="small">${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</p></div>
          <dl class="kv" style="grid-template-columns:110px 1fr">
            <dt>Check-in</dt><dd>${checkIn ? `${formatDate(checkIn)} · from 2:00 PM` : "Select date"}</dd>
            <dt>Check-out</dt><dd>${checkOut ? `${formatDate(checkOut)} · by 12:00 PM` : "Select date"}</dd>
            <dt>Guests</dt><dd>${adults} adult${adults === 1 ? "" : "s"}${children ? `, ${children} child${children === 1 ? "" : "ren"}` : ""}</dd>
          </dl>
          <div class="price-lines">
            ${nights ? `<div><span>${formatPrice(q.nightly)} × ${plural(nights, "night")}</span><span>${formatPrice(q.subtotal)}</span></div>
              ${q.discount ? `<div><span>Discount</span><span>−${formatPrice(q.discount)}</span></div>` : ""}
              ${q.cleaning ? `<div><span>Cleaning fee</span><span>${formatPrice(q.cleaning)}</span></div>` : ""}
              ${q.deposit ? `<div><span>Refundable deposit (separate)</span><span>${formatPrice(q.deposit)}</span></div>` : ""}
              <div class="price-total"><span>Total</span><span>${formatPrice(q.total)}</span></div>`
            : `<p class="form-note">Select dates to see pricing.</p>`}
          </div>
        </div>`;
      return { a, checkIn, checkOut, nights, q, adults, children };
    }
    form.addEventListener("change", renderSummary);
    form.addEventListener("input", renderSummary);
    renderSummary();

    /* ---------- account: required before any booking or payment ---------- */
    let account = null;
    const accountSlot = qs("#account-slot");

    const readSessionUser = async () => {
      /* Who we are now comes from /api/me, which is the only endpoint that knows
         about phone-first sessions (the provider's own /get-session does not). */
      try {
        const data = await ApiService.me();
        const user = data?.user || null;
        return user?.phone || user?.email ? user : null;
      } catch {
        return null;
      }
    };

    function renderAccount() {
      if (!accountSlot) return;
      if (account) {
        const emailField = qs("#guest-email");
        const synthAccount = isSynthEmail(account.email);
        if (emailField && !synthAccount) {
          emailField.value = account.email;
          emailField.readOnly = true;
          emailField.title = "This is the receipts address on your account.";
        }
        const payingAs = account.phone || (synthAccount ? "your phone account" : account.email) || "your account";
        accountSlot.innerHTML = `<p class="form-note">Paying as <strong>${escapeHtml(payingAs)}</strong>. This booking, its receipt and any refund stay in this account. <a class="text-link" href="${pageUrl("login.html")}">Use a different account</a></p>`;
        renderSummary();
        refreshBkOtp();
        return;
      }
      /* Keep whatever they have already typed if this runs twice. */
      if (accountSlot.dataset.ready === "true") return;
      accountSlot.dataset.ready = "true";
      accountSlot.innerHTML = `
        <p class="form-note">You need an account to pay — that is how your booking, receipt and any refund stay yours. Your WhatsApp number above is the account; just choose a password.</p>
        <div class="form-grid">
          <div class="field"><label>Choose a password</label><input id="acct-password" type="password" autocomplete="new-password"><p class="field-note small muted">At least 8 characters.</p><p class="field-error"></p></div>
          <div class="field"><label>Repeat password</label><input id="acct-confirm" type="password" autocomplete="new-password"><p class="field-error"></p></div>
        </div>
        <p class="small">Looking after a number that already has an account? Use the password you chose, or <a class="text-link" href="${pageUrl("login.html")}?next=booking.html">sign in first</a> — your dates and details are kept while you do.</p>`;
    }

    /* Creates the account (or signs the guest in with the password they typed) and
       returns it. Throws with a message the caller can show as-is. */
    async function ensureAccount(guestName, guestEmail) {
      if (account) return account;
      const password = qs("#acct-password")?.value || "";
      const confirm = qs("#acct-confirm")?.value || "";
      let ok = setFieldError(qs("#acct-password"), password.length >= 8 ? "" : "Use at least 8 characters");
      ok = setFieldError(qs("#acct-confirm"), password && confirm === password ? "" : "Passwords do not match") && ok;
      if (!ok) throw new Error("Choose a password to create your account.");

      /* The number typed in step 3 IS the account: this signs in when it already
         has one and creates it when it does not, exactly like the account page. */
      const parsedPhone = guestPreview();
      if (!parsedPhone.valid) throw new Error("Add your WhatsApp number first — it is how you sign in.");

      let result;
      try {
        result = await ApiService.signInOrCreate({
          phone: parsedPhone.e164,
          password,
          name: guestName,
        });
      } catch (err) {
        if (err?.code === "needs_verification") {
          throw new Error("This number was added before phone sign-in. Open the account page, choose “Forgot your password?”, and claim it with a WhatsApp code — then come back here.");
        }
        throw new Error(err.message || "We could not sign you in with that number and password.");
      }

      account = {
        email: result?.user?.email || guestEmail || "",
        name: guestName,
        phone: result?.user?.phone || parsedPhone.e164,
      };
      /* The account is real (Neon Auth created it); tell the rest of the site
         through the one service that owns "who is signed in", so the header
         updates without a reload. */
      const parsedForSession = guestPreview();
      SessionService.setUser({
        email: guestEmail,
        name: guestName,
        phone: parsedForSession.valid ? parsedForSession.e164 : qs("#guest-phone").value.trim(),
        country: parsedForSession.countryName,
        notificationPreference: readGuestPreference(),
        role: "guest",
      });
      renderAccount();
      toast("You're signed in.");
      return account;
    }

    (async () => {
      account = await readSessionUser();
      renderAccount();
    })();

    let step = 1;
    function showStep(n) {
      step = n;
      qsa(".booking-step").forEach((el, i) => el.classList.toggle("active", i === n - 1));
      qsa(".step-pill").forEach((el, i) => {
        el.classList.toggle("active", i === n - 1);
        el.classList.toggle("done", i < n - 1);
      });
      if (n === 3) refreshBkOtp();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    /* Finished-step headings are clickable to go back and change an answer.
       Forward jumps stay locked behind each step's own validation. */
    qsa(".step-pill").forEach((el, i) => {
      el.addEventListener("click", () => { if (i + 1 < step) showStep(i + 1); });
    });
    /* Nights the owner blocked or another guest booked come from the server, the
       same data the booking endpoint checks. Ask again before judging, so a tab
       left open for an hour cannot promise a night that has since gone. */
    async function ensureLiveAvailability(a) {
      if (AvailabilityService.hasFreshData(a)) return true;
      const result = await AvailabilityService.load(a.id);
      return result.ok;
    }

    async function validStep1() {
      const { a, checkIn, checkOut, adults, children } = renderSummary();
      let ok = true;
      ok = setFieldError(qs("#bk-checkin"), checkIn ? "" : "Select a check-in date") && ok;
      ok = setFieldError(qs("#bk-checkout"), checkOut ? "" : "Select a check-out date") && ok;
      if (!ok) return false;
      const live = await ensureLiveAvailability(a);
      const check = AvailabilityService.check(a, checkIn, checkOut);
      if (!check.available) { toast(check.reason); return false; }
      if (adults < 1) { toast("At least one adult is required."); return false; }
      if (adults + children > a.maxGuests) {
        toast(`This apartment sleeps a maximum of ${a.maxGuests} guests.`); return false;
      }
      /* Availability could not be re-checked: the server still has the final
         say when the booking is submitted, so we do not block the guest here. */
      if (!live) toast("We could not re-check availability just now — it is confirmed when you submit.");
      return true;
    }
    function validStep2() {
      let ok = true;
      ok = setFieldError(qs("#guest-first"), isRequired(qs("#guest-first").value) ? "" : "Enter your first name") && ok;
      ok = setFieldError(qs("#guest-last"), isRequired(qs("#guest-last").value) ? "" : "Enter your last name") && ok;
      return ok;
    }
    /* Step 3 judges the ID and the contact booking updates will use: the
       account email when signed in (otherwise the address typed here, which
       becomes the account created at payment), and a valid phone number
       whenever WhatsApp is the chosen channel — or whenever one is given. */
    function validStep3() {
      let ok = true;
      const govId = readGovId(guestIdSelect, qs("#guest-id-number"));
      const idErrorEl = qs("#guest-id-error");
      if (idErrorEl) idErrorEl.textContent = govId.valid ? "" : govId.error;
      ok = govId.valid && ok;
      /* The phone number is the account, so it is the only contact field that
         must be right here. The email is optional: it is a receipts address and
         the server accepts an empty one. */
      const typedEmail = qs("#guest-email").value.trim();
      if (typedEmail) ok = setFieldError(qs("#guest-email"), isEmail(typedEmail) ? "" : "Enter a valid email address, or leave it empty") && ok;
      const parsed = guestPreview();
      const phoneRequired = readGuestPreference() === "whatsapp";
      ok = setFieldError(qs("#guest-phone"), parsed.valid || (!phoneRequired && !guestPhoneInput.value.trim()) ? "" : parsed.error || "Enter a valid phone number") && ok;
      return ok;
    }
    qsa("[data-next]").forEach(b => b.onclick = async () => {
      if (step === 1 && !(await validStep1())) return;
      if (step === 2 && !validStep2()) return;
      if (step === 3 && !validStep3()) return;
      if (step === 3) { /* fill review */
        const { a, checkIn, checkOut, nights, q } = renderSummary();
        const parsed = readPhone(guestPhoneSelect, guestPhoneInput);
        const govId = readGovId(guestIdSelect, qs("#guest-id-number"));
        const preference = readGuestPreference();
        const acctEmail = account?.email || "";
        const typedEmail = qs("#guest-email").value.trim();
        const reviewEmail = (!isSynthEmail(acctEmail) && acctEmail) || typedEmail || acctEmail;
        const reviewPhone = parsed.valid ? parsed.e164 : (StorageService.getProfile()?.phone || "");
        const verifiedText = bkContactVerified() ? " · contact verified ✓" : " · contact not verified yet";
        qs("#review-slot").innerHTML = `
          <dl class="kv">
            <dt>Apartment</dt><dd>${escapeHtml(a.name)}, ${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</dd>
            <dt>Dates</dt><dd>${formatDate(checkIn)} → ${formatDate(checkOut)} (${plural(nights, "night")})</dd>
            <dt>Times</dt><dd>Check-in <strong>from 2:00 PM</strong> · Check-out <strong>by 12:00 PM</strong></dd>
            <dt>Guest</dt><dd>${escapeHtml(qs("#guest-first").value)} ${escapeHtml(qs("#guest-last").value)} · ${escapeHtml(reviewEmail)}${reviewPhone ? ` · ${escapeHtml(reviewPhone)}` : ""}</dd>
            <dt>ID</dt><dd>${escapeHtml(govId.label || "Government ID")} — recorded on this booking only</dd>
            <dt>Updates</dt><dd>${preference === "email" ? "By email" : "By WhatsApp"}${verifiedText} — booking, payment, check-in, stay and check-out messages</dd>
            <dt>Total</dt><dd><strong>${formatPrice(q.total)}</strong>${q.deposit ? ` + ${formatPrice(q.deposit)} refundable deposit` : ""}</dd>
          </dl>`;
      }
      showStep(Math.min(step + 1, 4));
    });
    qsa("[data-back]").forEach(b => b.onclick = () => showStep(Math.max(step - 1, 1)));

    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!(await validStep1())) { showStep(1); return; }
      if (!validStep2()) { showStep(2); return; }
      if (!validStep3()) { showStep(3); return; }
      if (!qs("#agree-terms").checked) { toast("Please agree to the terms to continue."); return; }
      const { a, checkIn, checkOut, nights, q, adults, children } = renderSummary();
      const guestName = `${qs("#guest-first").value.trim()} ${qs("#guest-last").value.trim()}`.trim();
      const typedEmail = qs("#guest-email").value.trim();
      const guestEmail = (account?.email && !isSynthEmail(account.email)) ? account.email : (typedEmail || account?.email || "");
      const phoneParsed = guestPreview();
      const guestPhone = phoneParsed.valid ? phoneParsed.e164 : (StorageService.getProfile()?.phone || "");
      const govId = readGovId(guestIdSelect, qs("#guest-id-number"));
      const notificationPreference = readGuestPreference();
      const submitBtn = form.querySelector('button[type="submit"]');
      const origText = submitBtn?.textContent || "Pay with Paystack";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Preparing your booking…";
      }

      try {
        const specialRequests = qs("#special-requests").value.trim();

        /* Account first. The server refuses a booking or a payment that is not
           attached to a signed-in guest, so this is the one gate, in the open. */
        if (submitBtn) submitBtn.textContent = account ? "Reserving your stay…" : "Creating your account…";
        await ensureAccount(guestName, guestEmail);
        if (submitBtn) submitBtn.textContent = "Reserving your stay…";

        /* The server prices and validates the stay. Nothing is stored in this
           browser until it has accepted the booking, so a rejected request can
           never leave a phantom booking in My Bookings. */
        const created = await ApiService.createBooking({
          apartmentId: a.id,
          guestName,
          guestEmail,
          guestPhone,
          phoneDialCode: phoneParsed.dialCode,
          phoneCountry: phoneParsed.countryName,
          guestIdType: govId.type,
          guestIdNumber: govId.normalized,
          notificationPreference,
          checkIn,
          checkOut,
          guests: adults + children,
          totalAmount: q.total,
          notes: specialRequests,
        });
        const bookingRef = created.booking?.reference;
        if (!bookingRef) throw new Error("The booking could not be saved. Please try again.");

        if (submitBtn) submitBtn.textContent = "Opening Paystack…";
        const payment = await ApiService.paystackInit({
          email: guestEmail,
          amount: q.total,
          reference: bookingRef,
          bookingReference: bookingRef,
          metadata: { bookingReference: bookingRef, apartmentId: a.id },
        });

        if (payment.authorizationUrl) {
          location.href = payment.authorizationUrl;
          return;
        }
        location.href = `${pageUrl("booking-success.html")}?ref=${encodeURIComponent(bookingRef)}`;
      } catch (err) {
        toast(err.message || "Could not start payment. Please try again.");
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }
}

/* ---------- Confirmation + Server-Side Paystack Verification ---------- */
const successRoot = qs("#booking-success-root");
if (successRoot) {
  const paystackRef = getParam("reference") || getParam("trxref");
  const bookingRef = getParam("ref") || paystackRef;

  (async () => {
    let verification = null;
    if (paystackRef) {
      successRoot.innerHTML = `<div class="card info-card" style="text-align:center">
        <h2>Verifying payment…</h2>
        <p class="small">Confirming transaction <strong>${escapeHtml(paystackRef)}</strong> with Paystack.</p>
      </div>`;
      try {
        verification = await ApiService.paystackVerify(paystackRef);
      } catch (err) {
        verification = { ok: false, paid: false, error: err.message };
      }
    }

    let dbBooking = null;
    if (bookingRef) {
      try {
        const res = await ApiService.lookupBooking({ reference: bookingRef });
        dbBooking = res.bookings?.[0] || null;
      } catch {}
    }

    const booking = dbBooking;
    if (!booking && !verification) {
      successRoot.innerHTML = `<div class="empty-state"><h3>Booking not found</h3>
        <p>Check your reference, or look the booking up with your phone number.</p>
        <a class="btn btn-primary" href="${pageUrl("booking-lookup.html")}">Find my booking</a></div>`;
      return;
    }

    const paid = Boolean(verification?.paid) || ["confirmed", "checked_in", "completed"].includes(booking?.status);
    const statusLabel = paid ? "Confirmed · Paid" : (verification?.error ? "Verification failed" : (booking?.status || "pending"));
    const badgeClass = paid ? "badge-success" : "badge-warning";
    const refText = booking?.reference || bookingRef || "—";
    const totalVal = booking?.total_amount ?? booking?.total ?? verification?.amount ?? 0;
    const guestText = booking?.guest_name || "";
    const guestEmailText = booking?.guest_email || "";
    const checkInText = booking?.check_in || booking?.checkIn ? formatDate(String(booking.check_in || booking.checkIn).slice(0, 10)) : "";
    const checkOutText = booking?.check_out || booking?.checkOut ? formatDate(String(booking.check_out || booking.checkOut).slice(0, 10)) : "";
    const datesText = checkInText && checkOutText ? `${checkInText} → ${checkOutText}` : "";
    const verifiedRef = verification?.reference || paystackRef || "";
    const paidAtISO = verification?.paidAt || booking?.paid_at || booking?.paidAt || (paid ? new Date().toISOString() : "");
    const paidAtText = paidAtISO ? formatDateTime(paidAtISO) : "";
    const bookedAtText = booking?.created_at || booking?.createdAt ? formatDateTime(booking.created_at || booking.createdAt) : "";
    const totalFormatted = formatPrice(Number(totalVal));
    const waText = paid
      ? [
          `Hello ${CONFIG.businessName}, I have completed payment for my booking.`,
          `Reference: ${refText}`,
          ...(verifiedRef ? [`Paystack Ref: ${verifiedRef}`] : []),
          ...(guestText ? [`Guest: ${guestText}`] : []),
          ...(guestEmailText ? [`Guest Email: ${guestEmailText}`] : []),
          ...(datesText ? [`Stay Dates: ${datesText}`] : []),
          `Amount Paid: ${totalFormatted}`,
          `Payment Date & Time: ${paidAtText}`,
          `Status: Paid · Confirmed`,
        ].join("\n")
      : `Hello ${CONFIG.businessName}, I need help with my booking.\nReference: ${refText}${guestText ? `\nGuest: ${guestText}` : ""}`;
    const waUrl = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(waText)}`;

    successRoot.innerHTML = `<div class="card info-card" style="text-align:center">
      <div class="success-icon">${paid ? "✓" : "!"}</div>
      <h2 style="margin-block:1rem .5rem">${paid ? "Payment confirmed" : "Booking request received"}</h2>
      <p>${paid
        ? "Your payment has been confirmed and your reservation is complete."
        : (verification?.error ? escapeHtml(verification.error) : "Complete payment to confirm your reservation.")}</p>
      <p style="margin-block:1rem">Reference<br><strong style="font-size:1.4rem">${escapeHtml(refText)}</strong></p>
      <span class="badge ${badgeClass}">Status: ${escapeHtml(statusLabel)}</span>
      <dl class="kv" style="text-align:left;margin-top:1.6rem">
        ${guestText ? `<dt>Guest</dt><dd>${escapeHtml(guestText)}</dd>` : ""}
        ${datesText ? `<dt>Dates</dt><dd>${escapeHtml(datesText)}</dd>` : ""}
        ${verifiedRef ? `<dt>Payment Ref</dt><dd>${escapeHtml(verifiedRef)}</dd>` : ""}
        ${paid && paidAtText ? `<dt>Payment Date &amp; Time</dt><dd>${escapeHtml(paidAtText)}</dd>` : ""}
        ${bookedAtText ? `<dt>Booked</dt><dd>${escapeHtml(bookedAtText)}</dd>` : ""}
        <dt>Total</dt><dd><strong>${totalFormatted}</strong></dd>
      </dl>
      ${paid ? `<div style="display:flex;gap:.6rem;justify-content:center;margin-top:1.4rem;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" id="btn-receipt-pdf">View / Save PDF Receipt</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-png">Download Image (PNG)</button>
        <button class="btn btn-outline" type="button" id="btn-receipt-copy">Copy Receipt</button>
      </div>` : ""}
      <div style="display:flex;gap:.7rem;justify-content:center;margin-top:1.2rem;flex-wrap:wrap">
        ${paid
          ? `<a class="btn btn-outline" id="btn-wa-share" href="${waUrl}" target="_blank" rel="noopener">Send payment details on WhatsApp</a>`
          : `<a class="btn btn-primary" href="${waUrl}" target="_blank" rel="noopener">Quick notify on WhatsApp</a>`}
        <a class="btn btn-outline" href="${pageUrl("my-bookings.html")}">View my bookings</a>
        <a class="btn btn-outline" href="${pageUrl("contact.html")}">Contact support</a>
      </div></div>`;

    if (paid) {
      const bizName = CONFIG.businessName || "Mosphat Luxury Apartment";
      const receiptLines = [
        ["Booking Reference", refText],
        ...(verifiedRef ? [["Paystack Reference", verifiedRef]] : []),
        ...(guestText ? [["Guest Name", guestText]] : []),
        ...(datesText ? [["Stay Dates", datesText]] : []),
        ["Payment Date & Time", paidAtText],
        ...(CONFIG.phone ? [["Contact Phone", CONFIG.phone]] : []),
        ...(CONFIG.email ? [["Contact Email", CONFIG.email]] : []),
      ];

      function buildReceiptCanvas() {
        const c = document.createElement("canvas");
        c.width = 900;
        c.height = 440 + receiptLines.length * 52 + 120;
        const ctx = c.getContext("2d");

        // Soft outer background + white rounded card
        ctx.fillStyle = "#f4f1ee";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(36, 36, c.width - 72, c.height - 72);

        // Luxury espresso header
        ctx.fillStyle = "#2b1710";
        ctx.fillRect(36, 36, c.width - 72, 150);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 32px Georgia, serif";
        ctx.fillText(bizName, 76, 102);
        ctx.fillStyle = "#d6c5bc";
        ctx.font = "16px system-ui, sans-serif";
        ctx.fillText(CONFIG.address || "Luxury Shortlet Stays · Abuja", 76, 134);

        // PAID pill badge
        ctx.fillStyle = "#16a34a";
        ctx.fillRect(c.width - 246, 86, 170, 42);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 15px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("✓ PAID · CONFIRMED", c.width - 161, 113);
        ctx.textAlign = "left";

        // Highlighted Total Band
        ctx.fillStyle = "#faf7f5";
        ctx.fillRect(76, 224, c.width - 152, 92);
        ctx.strokeStyle = "#e6ddd7";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(76, 224, c.width - 152, 92);
        ctx.fillStyle = "#6b7280";
        ctx.font = "15px system-ui, sans-serif";
        ctx.fillText("AMOUNT PAID", 104, 258);
        ctx.fillStyle = "#2b1710";
        ctx.font = "bold 34px system-ui, sans-serif";
        ctx.fillText(totalFormatted, 104, 298);
        ctx.textAlign = "right";
        ctx.fillStyle = "#6b7280";
        ctx.font = "14px system-ui, sans-serif";
        ctx.fillText("BOOKING REF", c.width - 104, 258);
        ctx.fillStyle = "#111827";
        ctx.font = "bold 24px system-ui, sans-serif";
        ctx.fillText(refText, c.width - 104, 294);
        ctx.textAlign = "left";

        // Detail rows
        let y = 370;
        for (const [k, v] of receiptLines) {
          ctx.fillStyle = "#6b7280";
          ctx.font = "17px system-ui, sans-serif";
          ctx.fillText(k, 76, y);
          ctx.fillStyle = "#111827";
          ctx.font = "600 17px system-ui, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(String(v), c.width - 76, y);
          ctx.textAlign = "left";
          ctx.strokeStyle = "#ede8e4";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(76, y + 18);
          ctx.lineTo(c.width - 76, y + 18);
          ctx.stroke();
          y += 52;
        }

        // Footer
        ctx.fillStyle = "#6b7280";
        ctx.font = "15px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`Thank you for staying with ${bizName}.`, c.width / 2, y + 36);
        ctx.font = "13px system-ui, sans-serif";
        ctx.fillStyle = "#9ca3af";
        ctx.fillText("Official electronic receipt · Verified via Paystack", c.width / 2, y + 62);
        return c;
      }

      qs("#btn-receipt-pdf")?.addEventListener("click", () => {
        const w = window.open("", "_blank", "width=760,height=900");
        if (!w) { toast("Allow pop-ups to open your printable receipt."); return; }
        const rowsHtml = receiptLines.map(([k, v]) =>
          `<tr><td>${escapeHtml(k)}</td><td class="val">${escapeHtml(v)}</td></tr>`
        ).join("");
        w.document.write(`<!doctype html><html><head><title>Receipt ${escapeHtml(refText)} — ${escapeHtml(bizName)}</title>
          <style>
            *{box-sizing:border-box}
            body{font-family:system-ui,-apple-system,sans-serif;background:#f4f1ee;margin:0;padding:36px 20px;color:#111827}
            .sheet{max-width:640px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 16px 40px rgba(43,23,16,.12)}
            .top{background:#2b1710;color:#fff;padding:28px 32px;display:flex;justify-content:space-between;align-items:center;gap:16px}
            .top h1{font-family:Georgia,serif;font-size:22px;margin:0}
            .top p{margin:4px 0 0;color:#d6c5bc;font-size:12px}
            .pill{background:#16a34a;color:#fff;font-weight:700;font-size:12px;padding:7px 14px;border-radius:999px;white-space:nowrap}
            .body{padding:28px 32px}
            .summary{background:#faf7f5;border:1px solid #e6ddd7;border-radius:10px;padding:18px 20px;display:flex;justify-content:space-between;align-items:center;margin-bottom:24px}
            .summary .lbl{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6b7280;margin-bottom:4px}
            .summary .amt{font-size:26px;font-weight:800;color:#2b1710}
            .summary .ref{font-size:18px;font-weight:700;color:#111827;text-align:right}
            table{width:100%;border-collapse:collapse;font-size:14px}
            td{padding:12px 0;color:#6b7280;border-bottom:1px solid #ede8e4}
            td.val{text-align:right;font-weight:600;color:#111827}
            .foot{text-align:center;margin-top:24px;font-size:12px;color:#6b7280}
            .foot small{display:block;margin-top:4px;color:#9ca3af}
            .btn{display:block;margin:22px auto 0;padding:11px 22px;background:#2b1710;color:#fff;border:0;border-radius:10px;cursor:pointer;font-size:14px;font-weight:600}
            @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border-radius:0}.no-print{display:none}}
          </style></head><body>
          <div class="sheet">
            <div class="top">
              <div><h1>${escapeHtml(bizName)}</h1><p>${escapeHtml(CONFIG.address || "Luxury Shortlet Stays · Abuja")}</p></div>
              <span class="pill">✓ PAID · CONFIRMED</span>
            </div>
            <div class="body">
              <div class="summary">
                <div><div class="lbl">Amount Paid</div><div class="amt">${escapeHtml(totalFormatted)}</div></div>
                <div><div class="lbl" style="text-align:right">Booking Ref</div><div class="ref">${escapeHtml(refText)}</div></div>
              </div>
              <table>${rowsHtml}</table>
              <div class="foot">Thank you for staying with ${escapeHtml(bizName)}.<small>Official electronic receipt · Verified via Paystack</small></div>
              <button class="btn no-print" onclick="window.print()">Print / Save as PDF</button>
            </div>
          </div></body></html>`);
        w.document.close();
      });

      qs("#btn-receipt-png")?.addEventListener("click", () => {
        const c = buildReceiptCanvas();
        const a = document.createElement("a");
        a.download = `receipt-${refText}.png`;
        a.href = c.toDataURL("image/png");
        a.click();
        toast("Receipt image downloaded.");
      });

      qs("#btn-receipt-copy")?.addEventListener("click", async () => {
        const text = [`${bizName} — OFFICIAL PAYMENT RECEIPT`, `Status: PAID · CONFIRMED`, `Amount Paid: ${totalFormatted}`, ...receiptLines.map(([k, v]) => `${k}: ${v}`)].join("\n");
        try {
          await navigator.clipboard.writeText(text);
          toast("Receipt copied to clipboard.");
        } catch {
          toast("Could not copy receipt.");
        }
      });

      /* No pictures any more: the owner gets a plain WhatsApp message with the
         payment details, sent to the WhatsApp number set in Admin → Site
         Settings (CONFIG.whatsapp, already baked into waUrl above). */
      qs("#btn-wa-share")?.addEventListener("click", (e) => {
        e.preventDefault();
        window.open(waUrl, "_blank", "noopener");
        toast("Opening WhatsApp with your payment details.");
      });

    }
  })();
}

/* ---------- Booking lookup ---------- */
const lookupForm = qs("#lookup-form");
if (lookupForm) {
  /* Same country selector + trunk-zero handling as every other phone field. */
  initPhoneInput({
    select: qs("#lookup-phone-country"),
    input: qs("#lookup-phone"),
    hint: qs("#lookup-phone-hint"),
  });

  lookupForm.addEventListener("submit", e => {
    e.preventDefault();
    const ref = qs("#lookup-ref").value, phoneRaw = qs("#lookup-phone").value;
    const parsedLookupPhone = readPhone(qs("#lookup-phone-country"), qs("#lookup-phone"));
    let ok = setFieldError(qs("#lookup-ref"), isRequired(ref) ? "" : "Enter your booking reference");
    ok = setFieldError(qs("#lookup-phone"), parsedLookupPhone.valid ? "" : parsedLookupPhone.error || "Enter the phone number used for the booking") && ok;
    if (!ok) return;
    const slot = qs("#lookup-result");
    const button = lookupForm.querySelector('button[type="submit"]');
    const originalText = button?.textContent || "Find booking";
    if (button) { button.disabled = true; button.textContent = "Looking…"; }
    slot.innerHTML = `<p class="small">Checking that reference…</p>`;

    const finish = () => { if (button) { button.disabled = false; button.textContent = originalText; } };

    (async () => {
      let booking = null;
      let serverError = "";
      try {
        const res = await ApiService.lookupBooking({ reference: ref.trim(), phone: parsedLookupPhone.e164 });
        booking = res.bookings?.[0] || null;
      } catch (err) {
        serverError = err.message || "";
      }

      finish();

      if (!booking) {
        slot.innerHTML = `<div class="empty-state"><h3>No booking found</h3>
          <p>${escapeHtml(serverError || "Check the reference and phone number, then try again.")}</p>
          <a class="btn btn-outline btn-sm" href="${pageUrl("contact.html")}">Message us</a></div>`;
        return;
      }

      const aptId = booking.apartment_id || booking.apartmentId;
      const a = ApartmentService.getById(aptId);
      const guest = booking.guest_name
        ? escapeHtml(booking.guest_name)
        : `${escapeHtml(booking.guest?.firstName || "")} ${escapeHtml(booking.guest?.lastName || "")}`.trim();
      const checkIn = String(booking.check_in || booking.checkIn || "").slice(0, 10);
      const checkOut = String(booking.check_out || booking.checkOut || "").slice(0, 10);
      const paidAt = booking.paid_at || booking.paidAt || "";
      const total = Number(booking.total_amount ?? booking.total ?? 0);

      slot.innerHTML = `<div class="card info-card">
        <div class="flex-between"><h3>${escapeHtml(booking.reference)}</h3>
        <span class="badge ${booking.status === "cancelled" ? "" : "badge-success"}">${escapeHtml(booking.status)}</span></div>
        <dl class="kv" style="margin-top:1.2rem">
          <dt>Apartment</dt><dd>${a ? escapeHtml(a.name) + ", " + escapeHtml(a.city) : "—"}</dd>
          ${guest ? `<dt>Guest</dt><dd>${guest}</dd>` : ""}
          <dt>Dates</dt><dd>${formatDate(checkIn)} → ${formatDate(checkOut)}</dd>
          ${paidAt ? `<dt>Payment Date &amp; Time</dt><dd>${escapeHtml(formatDateTime(paidAt))}</dd>` : ""}
          <dt>Total</dt><dd><strong>${formatPrice(total)}</strong></dd>
        </dl>
        <a class="btn btn-outline" style="margin-top:1.2rem" href="${pageUrl("booking-success.html")}?ref=${encodeURIComponent(booking.reference)}">Open receipt</a>
      </div>`;
    })();
  });
}
