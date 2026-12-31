/* Frontend API client for Netlify Functions backed by Neon
   (Postgres, Auth, Object Storage). Uses relative /api/* URLs so
   zero secret keys ever exist in the browser.

   Every call goes through utils/net.js, so every call has a deadline: a request
   that never answers can no longer leave a button saying "Saving…" forever or a
   page waiting on data that will not come. GETs are retried once; writes are
   not, so a booking or a payment is never submitted twice. */
import { fetchJSON } from "../utils/net.js";

function request(path, options = {}) {
  const { headers: optHeaders, timeout, retry, ...rest } = options;
  return fetchJSON(path, {
    timeout: timeout ?? 15000,
    ...(retry != null ? { retry } : {}),
    headers: {
      ...(rest.body ? { "content-type": "application/json" } : {}),
      ...(optHeaders || {}),
    },
    ...rest,
  });
}

export const ApiService = {
  health() {
    return request("/api/health");
  },

  listApartments() {
    return request("/api/apartments");
  },

  getApartment(id) {
    return request(`/api/apartments?id=${encodeURIComponent(id)}`);
  },

  lookupBooking({ reference, email }) {
    const q = new URLSearchParams();
    if (reference) q.set("reference", reference);
    if (email) q.set("email", email);
    return request(`/api/bookings?${q.toString()}`);
  },

  createBooking(payload) {
    return request("/api/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  authSession() {
    return request("/api/auth/get-session");
  },

  authSignIn(email, password) {
    return request("/api/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  authSignUp(name, email, password) {
    return request("/api/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
  },

  authSignOut() {
    return request("/api/auth/sign-out", { method: "POST", body: JSON.stringify({}) });
  },

  /* Password reset. Neon Auth owns the tokens and the email; the link it sends
     points back at our /pages/reset-password.html with ?token=... in the URL. */
  authRequestPasswordReset(email, redirectTo) {
    return request("/api/auth/request-password-reset", {
      method: "POST",
      body: JSON.stringify({ email, redirectTo }),
    });
  },

  authResetPassword(token, newPassword) {
    return request("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    });
  },

  /* Change password while signed in: proves the current password, then sets
     the new one. The session (and its cookie) carries the identity. */
  authChangePassword(currentPassword, newPassword) {
    return request("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  /* Phone sign-in + recovery via the Neon phone plugin. Codes are delivered
     to WhatsApp by our neon-phone-webhook receiver (docs/phone-auth.md);
     every call fails gracefully until the plugin is enabled in the Neon
     console, and callers fall back to email/password flows. */
  signInPhoneNumber(phoneNumber, password) {
    return request("/api/auth/sign-in/phone-number", {
      method: "POST",
      body: JSON.stringify({ phoneNumber, password }),
    });
  },

  phoneSendOtp(phoneNumber) {
    return request("/api/auth/phone-number/send-otp", {
      method: "POST",
      body: JSON.stringify({ phoneNumber }),
    });
  },

  phoneVerify({ phoneNumber, code, updatePhoneNumber = false }) {
    return request("/api/auth/phone-number/verify", {
      method: "POST",
      body: JSON.stringify({ phoneNumber, code, updatePhoneNumber }),
    });
  },

  requestPhonePasswordReset(phoneNumber) {
    return request("/api/auth/phone-number/request-password-reset", {
      method: "POST",
      body: JSON.stringify({ phoneNumber }),
    });
  },

  resetPhonePassword({ phoneNumber, otp, newPassword }) {
    return request("/api/auth/phone-number/reset-password", {
      method: "POST",
      body: JSON.stringify({ phoneNumber, otp, newPassword }),
    });
  },

  me() {
    return request("/api/me");
  },

  saveMyProfile({ name, phone, country, phoneDialCode, notificationPreference }) {
    return request("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ name, phone, country, phoneDialCode, notificationPreference }),
    });
  },

  /* OTP contact verification: request a 6-digit code on the guest's chosen
     channel (WhatsApp or email), then verify it. The server sends it from
     the account's own phone/email — the browser never supplies a destination. */
  requestOtp({ channel } = {}) {
    return request("/api/otp", {
      method: "POST",
      body: JSON.stringify({ action: "request", channel }),
    });
  },

  verifyOtp({ channel, code } = {}) {
    return request("/api/otp", {
      method: "POST",
      body: JSON.stringify({ action: "verify", channel, code }),
    });
  },

  /* Guests cancel their own booking: reference + the email it was made with. */
  cancelBooking({ reference, email }) {
    return request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({ action: "cancel", reference, email }),
    });
  },

  adminStats() {
    return request("/api/admin-stats");
  },

  saveApartment(payload) {
    return request("/api/apartments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteApartment(id) {
    return request(`/api/apartments?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  listAllBookings() {
    return request("/api/bookings?all=1");
  },

  updateBookingStatus(id, status) {
    return request("/api/bookings", {
      method: "PATCH",
      body: JSON.stringify({ id, status }),
    });
  },

  deleteBooking(id) {
    return request(`/api/bookings?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  uploadFile({ fileName, contentType, dataBase64 }) {
    return request("/api/upload", {
      method: "POST",
      body: JSON.stringify({ fileName, contentType, dataBase64 }),
    });
  },

  getSiteSettings() {
    return request("/api/site-settings");
  },

  saveSiteSettings(settings) {
    return request("/api/site-settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  },

  listNewsletter() {
    return request("/api/newsletter");
  },

  removeNewsletter(email) {
    return request(`/api/newsletter?email=${encodeURIComponent(email)}`, { method: "DELETE" });
  },

  listReviews(apartmentId) {
    const q = apartmentId ? `?apartmentId=${encodeURIComponent(apartmentId)}` : "";
    return request(`/api/reviews${q}`);
  },

  createReview(payload) {
    return request("/api/reviews", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteReview(id) {
    return request(`/api/reviews?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  listUsers() {
    return request("/api/admin-users");
  },

  saveUser(payload) {
    return request("/api/admin-users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateUser(payload) {
    return request("/api/admin-users", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteUser(userId) {
    return request(`/api/admin-users?userId=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
  },

  listLocations() {
    return request("/api/locations");
  },

  saveLocation(payload) {
    return request("/api/locations", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteLocation(id) {
    return request(`/api/locations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  /* Admin → Activity log: filtered server-side, paginated server-side. */
  listActivity(params = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== "" && value != null) query.set(key, String(value));
    }
    const qs = query.toString();
    return request(`/api/activity${qs ? `?${qs}` : ""}`);
  },

  clearActivityBefore(date) {
    return request(`/api/activity?before=${encodeURIComponent(date)}`, { method: "DELETE" });
  },

  paystackInit(payload) {
    return request("/api/paystack-init", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  paystackVerify(reference) {
    return request(`/api/paystack-verify?reference=${encodeURIComponent(reference)}`);
  },
};
