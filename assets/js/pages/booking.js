import { qs, qsa, escapeHtml, getParam, pageUrl, assetUrl, todayISO, addDaysISO, nightsBetween } from "../utils/helpers.js";
import { CONFIG } from "../config.js";
import { ApartmentService } from "../services/apartment-service.js";
import { AvailabilityService } from "../services/availability-service.js";
import { BookingService } from "../services/booking-service.js";
import { ApiService } from "../services/api-service.js";
import { StorageService } from "../services/storage-service.js";
import { formatPrice, formatDate, formatDateTime, formatTime, plural } from "../utils/formatters.js";
import { isEmail, isPhone, isRequired, setFieldError } from "../utils/validators.js";
import { toast } from "../components/notifications.js";

/* ---------- Booking journey ---------- */
const form = qs("#booking-form");
if (form) {
  const apartments = ApartmentService.getAll();
  const select = qs("#bk-apartment");
  select.innerHTML = apartments.map(a =>
    `<option value="${a.slug}">${escapeHtml(a.name)} — ${escapeHtml(a.neighbourhood)}, ${escapeHtml(a.city)}</option>`).join("");
  /* A link to an apartment that no longer exists must not silently book the
     first apartment in the list. */
  const requestedSlug = getParam("slug");
  if (requestedSlug) {
    const requested = ApartmentService.getBySlug(requestedSlug);
    if (!requested) {
      form.dataset.missingApartment = "true";
      qs("#booking-summary").innerHTML = `<div class="empty-state">
        <h3>Apartment not found</h3>
        <p>The apartment in this link is no longer available.</p>
        <a class="btn btn-primary" href="${pageUrl("apartments.html")}">Browse all apartments</a></div>`;
      qsa("[data-next], #booking-form button[type=submit]").forEach(el => el.disabled = true);
    } else {
      select.value = requested.slug;
    }
  }
  qs("#bk-checkin").value = getParam("checkIn");
  qs("#bk-checkout").value = getParam("checkOut");
  qs("#bk-checkin").min = todayISO(); qs("#bk-checkout").min = todayISO();
  qs("#bk-checkin").addEventListener("change", () => {
    const checkIn = qs("#bk-checkin").value;
    if (!checkIn) return;
    qs("#bk-checkout").min = addDaysISO(checkIn, 1);
    if (qs("#bk-checkout").value && qs("#bk-checkout").value <= checkIn) qs("#bk-checkout").value = "";
  });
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

  const current = () => select.value ? ApartmentService.getBySlug(select.value) : (apartments[0] || null);
  function renderSummary() {
    if (form.dataset.missingApartment === "true") return;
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
    const summary = renderSummary();
    if (!summary) { toast("No apartment is selected. Please pick one to continue."); return false; }
    const { a, checkIn, checkOut, adults, children } = summary;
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
      const summary = renderSummary();
      if (!summary) { toast("No apartment is selected. Please pick one to continue."); return; }
      const { a, checkIn, checkOut, nights, q } = summary;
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

  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!validStep1() || !validStep2()) { showStep(1); return; }
    if (!qs("#agree-terms").checked) { toast("Please agree to the terms to continue."); return; }
    const summary = renderSummary();
    if (!summary) { toast("No apartment is selected. Please pick one to continue."); return; }
    const { a, checkIn, checkOut, nights, q, adults, children } = summary;
    const guestName = `${qs("#guest-first").value.trim()} ${qs("#guest-last").value.trim()}`.trim();
    const guestEmail = qs("#guest-email").value.trim();
    const guestPhone = qs("#guest-phone").value.trim();
    const submitBtn = form.querySelector('button[type="submit"]');
    const origText = submitBtn?.textContent || "Pay with Paystack";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Redirecting to Paystack…";
    }

    try {
      const localBooking = BookingService.create({
        apartmentId: a.id, checkIn, checkOut, adults, children, nights,
        specialRequests: qs("#special-requests").value.trim(),
        paymentMethod: "Paystack",
        guest: {
          firstName: qs("#guest-first").value.trim(),
          lastName: qs("#guest-last").value.trim(),
          email: guestEmail, phone: guestPhone,
          country: qs("#guest-country").value
        },
        total: q.total
      });

      const created = await ApiService.createBooking({
        reference: localBooking.reference,
        apartmentId: a.id,
        guestName,
        guestEmail,
        guestPhone,
        checkIn,
        checkOut,
        guests: adults + children,
        totalAmount: q.total,
        notes: qs("#special-requests").value.trim(),
      });
      const bookingRef = created.booking?.reference || localBooking.reference;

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

    const booking = dbBooking || BookingService.getByReference(bookingRef);
    if (!booking && !verification) {
      successRoot.innerHTML = `<div class="empty-state"><h3>Booking not found</h3>
        <p>Check your reference, or look the booking up with your email.</p>
        <a class="btn btn-primary" href="${pageUrl("booking-lookup.html")}">Find my booking</a></div>`;
      return;
    }

    const paid = Boolean(verification?.paid) || ["confirmed", "checked_in", "completed"].includes(booking?.status);
    const statusLabel = paid ? "Confirmed · Paid" : (verification?.error ? "Verification failed" : (booking?.status || "pending"));
    const badgeClass = paid ? "badge-success" : "badge-warning";
    const refText = booking?.reference || bookingRef || "—";
    const totalVal = booking?.total_amount ?? booking?.total ?? verification?.amount ?? 0;
    const guestText = booking?.guest_name || (booking?.guest ? `${booking.guest.firstName} ${booking.guest.lastName}` : "");
    const checkInText = booking?.check_in || booking?.checkIn ? formatDate(String(booking.check_in || booking.checkIn).slice(0, 10)) : "";
    const checkOutText = booking?.check_out || booking?.checkOut ? formatDate(String(booking.check_out || booking.checkOut).slice(0, 10)) : "";
    const datesText = checkInText && checkOutText ? `${checkInText} → ${checkOutText}` : "";
    const verifiedRef = verification?.reference || paystackRef || "";
    const paidAtISO = verification?.paidAt || booking?.paid_at || booking?.paidAt || (paid ? new Date().toISOString() : "");
    const paidAtText = paidAtISO ? formatDateTime(paidAtISO) : "";
    const bookedAtText = booking?.created_at || booking?.createdAt ? formatDateTime(booking.created_at || booking.createdAt) : "";
    const holdRaw = booking?.hold_expires_at || booking?.holdExpiresAt || "";
    const holdActive = !paid && holdRaw && new Date(String(holdRaw).replace(" ", "T")).getTime() > Date.now();
    const holdText = holdActive ? formatTime(holdRaw) : "";
    const totalFormatted = formatPrice(Number(totalVal));
    const waText = paid
      ? [
          `Hello ${CONFIG.businessName}, I have completed payment for my booking.`,
          `Reference: ${refText}`,
          ...(verifiedRef ? [`Paystack Ref: ${verifiedRef}`] : []),
          ...(guestText ? [`Guest: ${guestText}`] : []),
          ...(booking?.guest_email ? [`Guest Email: ${booking.guest_email}`] : []),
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
        ? "Your payment has been verified by our server and your reservation is confirmed."
        : (verification?.error ? escapeHtml(verification.error) : "Complete payment to confirm your reservation.")}</p>
      ${holdActive ? `<p class="form-note">We are holding these dates for you until <strong>${escapeHtml(holdText)}</strong>. After that they return to general availability.</p>` : ""}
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

      /* Keep the guest's own copy in sync so My Bookings shows the same
         payment date + time, not a bare date. */
      try {
        if (paid && paidAtISO && StorageService.getBookings().some(b => b.reference === refText)) {
          StorageService.updateBooking(refText, { status: "confirmed", paidAt: paidAtISO });
        }
      } catch {}
    }
  })();
}

/* ---------- Booking lookup ---------- */
const lookupForm = qs("#lookup-form");
if (lookupForm) {
  lookupForm.addEventListener("submit", async e => {
    e.preventDefault();
    const ref = qs("#lookup-ref").value, email = qs("#lookup-email").value;
    let ok = setFieldError(qs("#lookup-ref"), isRequired(ref) ? "" : "Enter your booking reference");
    ok = setFieldError(qs("#lookup-email"), isEmail(email) ? "" : "Enter the email used for the booking") && ok;
    if (!ok) return;
    const slot = qs("#lookup-result");
    const submitBtn = lookupForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    slot.innerHTML = `<p class="small">Looking up your booking…</p>`;

    /* Real bookings live in Postgres — check the server first so a guest on a
       new device (or a cleared browser) can still find their stay. */
    let booking = null;
    try {
      const res = await ApiService.lookupBooking({ reference: ref.trim(), email: email.trim() });
      const row = (res.bookings || []).find(b =>
        String(b.reference || "").toUpperCase() === ref.trim().toUpperCase() &&
        String(b.guest_email || "").toLowerCase() === email.trim().toLowerCase());
      if (row) {
        booking = {
          reference: row.reference,
          status: row.status,
          checkIn: String(row.check_in || "").slice(0, 10),
          checkOut: String(row.check_out || "").slice(0, 10),
          total: row.total_amount != null ? Number(row.total_amount) : 0,
          paidAt: row.paid_at || null,
          apartmentId: row.apartment_id,
          guest: { firstName: String(row.guest_name || "").split(" ")[0], lastName: String(row.guest_name || "").split(" ").slice(1).join(" ") },
        };
      }
    } catch {}
    if (!booking) booking = BookingService.getByReference(ref, email);
    if (submitBtn) submitBtn.disabled = false;
    if (!booking) {
      slot.innerHTML = `<div class="empty-state"><h3>No booking found</h3>
        <p>Check the reference and email, then try again.</p></div>`;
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
        ${booking.paidAt ? `<dt>Payment Date &amp; Time</dt><dd>${escapeHtml(formatDateTime(booking.paidAt))}</dd>` : ""}
        <dt>Total</dt><dd><strong>${formatPrice(booking.total)}</strong></dd>
      </dl>
      ${a ? `<a class="btn btn-outline" style="margin-top:1.2rem" href="${pageUrl("apartment-details.html")}?slug=${a.slug}">View apartment</a>` : ""}
    </div>`;
  });
}
