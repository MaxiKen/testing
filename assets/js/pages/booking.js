import { qs, qsa, escapeHtml, getParam, pageUrl, assetUrl, todayISO, nightsBetween } from "../utils/helpers.js";
import { ApartmentService } from "../services/apartment-service.js";
import { AvailabilityService } from "../services/availability-service.js";
import { BookingService } from "../services/booking-service.js";
import { StorageService } from "../services/storage-service.js";
import { formatPrice, formatDate, plural } from "../utils/formatters.js";
import { isEmail, isPhone, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";

/* ---------- Booking journey ---------- */
const form = qs("#booking-form");
if (form) {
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

  const profile = StorageService.getProfile();
  if (profile) {
    qs("#guest-first").value = profile.firstName || "";
    qs("#guest-last").value = profile.lastName || "";
    qs("#guest-email").value = profile.email || "";
    qs("#guest-phone").value = profile.phone || "";
    qs("#guest-country").value = profile.country || "Nigeria";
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
          <dt>Check-in</dt><dd>${checkIn ? formatDate(checkIn) : "Select date"}</dd>
          <dt>Check-out</dt><dd>${checkOut ? formatDate(checkOut) : "Select date"}</dd>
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

  let step = 1;
  function showStep(n) {
    step = n;
    qsa(".booking-step").forEach((el, i) => el.classList.toggle("active", i === n - 1));
    qsa(".step-pill").forEach((el, i) => el.classList.toggle("active", i === n - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function validStep1() {
    const { a, checkIn, checkOut, adults, children } = renderSummary();
    let ok = true;
    ok = setFieldError(qs("#bk-checkin"), checkIn ? "" : "Select a check-in date") && ok;
    ok = setFieldError(qs("#bk-checkout"), checkOut ? "" : "Select a check-out date") && ok;
    if (!ok) return false;
    const check = AvailabilityService.check(a, checkIn, checkOut);
    if (!check.available) { toast(check.reason); return false; }
    if (adults < 1) { toast("At least one adult is required."); return false; }
    if (adults + children > a.maxGuests) {
      toast(`This apartment sleeps a maximum of ${a.maxGuests} guests.`); return false;
    }
    return true;
  }
  function validStep2() {
    let ok = true;
    ok = setFieldError(qs("#guest-first"), isRequired(qs("#guest-first").value) ? "" : "Enter your first name") && ok;
    ok = setFieldError(qs("#guest-last"), isRequired(qs("#guest-last").value) ? "" : "Enter your last name") && ok;
    ok = setFieldError(qs("#guest-email"), isEmail(qs("#guest-email").value) ? "" : "Enter a valid email address") && ok;
    ok = setFieldError(qs("#guest-phone"), isPhone(qs("#guest-phone").value) ? "" : "Enter a valid phone number, e.g. +234 801 234 5678") && ok;
    return ok;
  }
  qsa("[data-next]").forEach(b => b.onclick = () => {
    if (step === 1 && !validStep1()) return;
    if (step === 2 && !validStep2()) return;
    if (step === 2) { /* fill review */
      const { a, checkIn, checkOut, nights, q } = renderSummary();
      qs("#review-slot").innerHTML = `
        <dl class="kv">
          <dt>Apartment</dt><dd>${escapeHtml(a.name)}, ${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</dd>
          <dt>Dates</dt><dd>${formatDate(checkIn)} → ${formatDate(checkOut)} (${plural(nights, "night")})</dd>
          <dt>Guest</dt><dd>${escapeHtml(qs("#guest-first").value)} ${escapeHtml(qs("#guest-last").value)} · ${escapeHtml(qs("#guest-email").value)} · ${escapeHtml(qs("#guest-phone").value)}</dd>
          <dt>Total</dt><dd><strong>${formatPrice(q.total)}</strong>${q.deposit ? ` + ${formatPrice(q.deposit)} refundable deposit` : ""}</dd>
        </dl>`;
    }
    showStep(Math.min(step + 1, 3));
  });
  qsa("[data-back]").forEach(b => b.onclick = () => showStep(Math.max(step - 1, 1)));

  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!validStep1() || !validStep2()) { showStep(1); return; }
    if (!qs("#agree-terms").checked) { toast("Please agree to the terms to continue."); return; }
    const { a, checkIn, checkOut, nights, q, adults, children } = renderSummary();
    const booking = BookingService.create({
      apartmentId: a.id, checkIn, checkOut, adults, children, nights,
      specialRequests: qs("#special-requests").value.trim(),
      paymentMethod: qs("[name=payment]:checked")?.value || "Bank transfer",
      guest: { firstName: qs("#guest-first").value.trim(), lastName: qs("#guest-last").value.trim(),
               email: qs("#guest-email").value.trim(), phone: qs("#guest-phone").value.trim(),
               country: qs("#guest-country").value },
      total: q.total
    });
    location.href = `${pageUrl("booking-success.html")}?ref=${encodeURIComponent(booking.reference)}`;
  });
}

/* ---------- Confirmation ---------- */
const successRoot = qs("#booking-success-root");
if (successRoot) {
  const booking = BookingService.getByReference(getParam("ref"));
  if (!booking) {
    successRoot.innerHTML = `<div class="empty-state"><h3>Booking not found</h3>
      <p>Check your reference, or look the booking up with your email.</p>
      <a class="btn btn-primary" href="${pageUrl("booking-lookup.html")}">Find my booking</a></div>`;
  } else {
    const a = ApartmentService.getById(booking.apartmentId);
    successRoot.innerHTML = `<div class="card info-card" style="text-align:center">
      <div class="success-icon">✓</div>
      <h2 style="margin-block:1rem .5rem">Booking request received</h2>
      <p>This is a <strong>simulated demo booking</strong> — no payment was taken and no
         reservation has been confirmed with the property yet.</p>
      <p style="margin-block:1rem">Reference<br><strong style="font-size:1.4rem">${escapeHtml(booking.reference)}</strong></p>
      <span class="badge badge-warning">Status: ${escapeHtml(booking.status)}</span>
      <dl class="kv" style="text-align:left;margin-top:1.6rem">
        <dt>Apartment</dt><dd>${a ? escapeHtml(a.name) + ", " + escapeHtml(a.neighbourhood) + ", " + escapeHtml(a.city) : "—"}</dd>
        <dt>Guest</dt><dd>${escapeHtml(booking.guest.firstName)} ${escapeHtml(booking.guest.lastName)} · ${escapeHtml(booking.guest.email)}</dd>
        <dt>Dates</dt><dd>${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)} (${plural(booking.nights, "night")})</dd>
        <dt>Guests</dt><dd>${booking.adults} adult(s)${booking.children ? `, ${booking.children} child(ren)` : ""}</dd>
        <dt>Total</dt><dd><strong>${formatPrice(booking.total)}</strong></dd>
      </dl>
      <div style="display:flex;gap:.7rem;justify-content:center;margin-top:1.8rem;flex-wrap:wrap">
        <a class="btn btn-primary" href="${pageUrl("my-bookings.html")}">View my bookings</a>
        <a class="btn btn-outline" href="${pageUrl("contact.html")}">Contact support</a>
      </div></div>`;
  }
}

/* ---------- Booking lookup ---------- */
const lookupForm = qs("#lookup-form");
if (lookupForm) {
  lookupForm.addEventListener("submit", e => {
    e.preventDefault();
    const ref = qs("#lookup-ref").value, email = qs("#lookup-email").value;
    let ok = setFieldError(qs("#lookup-ref"), isRequired(ref) ? "" : "Enter your booking reference");
    ok = setFieldError(qs("#lookup-email"), isEmail(email) ? "" : "Enter the email used for the booking") && ok;
    if (!ok) return;
    const booking = BookingService.getByReference(ref, email);
    const slot = qs("#lookup-result");
    if (!booking) {
      slot.innerHTML = `<div class="empty-state"><h3>No booking found</h3>
        <p>Check the reference and email, then try again. Demo tip: reference
        <strong>DEMO-123456</strong> with <strong>guest@example.com</strong>.</p></div>`;
      return;
    }
    const a = ApartmentService.getById(booking.apartmentId);
    slot.innerHTML = `<div class="card info-card">
      <div class="flex-between"><h3>${escapeHtml(booking.reference)}</h3>
      <span class="badge ${booking.status === "cancelled" ? "" : "badge-success"}">${escapeHtml(booking.status)}</span></div>
      <dl class="kv" style="margin-top:1.2rem">
        <dt>Apartment</dt><dd>${a ? escapeHtml(a.name) + ", " + escapeHtml(a.city) : "—"}</dd>
        <dt>Guest</dt><dd>${escapeHtml(booking.guest.firstName)} ${escapeHtml(booking.guest.lastName)}</dd>
        <dt>Dates</dt><dd>${formatDate(booking.checkIn)} → ${formatDate(booking.checkOut)}</dd>
        <dt>Total</dt><dd><strong>${formatPrice(booking.total)}</strong></dd>
      </dl>
      ${a ? `<a class="btn btn-outline" style="margin-top:1.2rem" href="${pageUrl("apartment-details.html")}?slug=${a.slug}">View apartment</a>` : ""}
    </div>`;
  });
}
