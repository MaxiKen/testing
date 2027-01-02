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

  /* The signed-in guest's own bookings. No email, no reference: the session is
     the identity. */
  myBookings() {
    return request("/api/bookings?mine=1");
  },

  /* The guest-facing lookup: both halves must match. The phone number is the
     same secret the guest signs in with. */
  lookupBooking({ reference, phone }) {
    const q = new URLSearchParams();
    if (reference) q.set("reference", reference);
    if (phone) q.set("phone", phone);
    return request(`/api/bookings?${q.toString()}`);
  },

  createBooking(payload) {
    return request("/api/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  /* Staff sign-in only: the owner's own admin account still lives in the email
     auth provider. Guests use the account calls below. */
  authSignIn(email, password) {
    return request("/api/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  /* ---------- the one account endpoint ---------- */

  /* Is this number on WhatsApp? Answered by Sendchamp; never says whether the
     number already has an account. */
  checkWhatsAppNumber(phone) {
    return request("/api/account", {
      method: "POST",
      body: JSON.stringify({ action: "check", phone }),
    });
  },

  /* Signs in, or creates the account when the number is new. The server decides,
     so there is one button on one page. */
  signInOrCreate({ phone, password, name }) {
    return request("/api/account", {
      method: "POST",
      body: JSON.stringify({ action: "signin", phone, password, name }),
    });
  },

  /* Recovery: a WhatsApp code, then a new password. */
  requestPasswordCode(phone) {
    return request("/api/account", {
      method: "POST",
      body: JSON.stringify({ action: "recover-request", phone }),
    });
  },

  verifyPasswordCode({ phone, code, password }) {
    return request("/api/account", {
      method: "POST",
      body: JSON.stringify({ action: "recover-verify", phone, code, password }),
    });
  },

  changePassword(currentPassword, password) {
    return request("/api/account", {
      method: "POST",
      body: JSON.stringify({ action: "change-password", currentPassword, password }),
    });
  },

  signOut() {
    return request("/api/account", { method: "POST", body: JSON.stringify({ action: "signout" }) });
  },

  me() {
    return request("/api/me");
  },

  saveMyProfile({ name, phone, email, country, phoneDialCode, notificationPreference, phoneLinked }) {
    return request("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ name, phone, email, country, phoneDialCode, notificationPreference, phoneLinked }),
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

  /* Guests cancel their own booking: signed in, or reference + phone number. */
  cancelBooking({ reference, phone }) {
    return request("/api/bookings", {
      method: "POST",
      body: JSON.stringify({ action: "cancel", reference, phone }),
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
