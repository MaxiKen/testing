/* Frontend API client for Netlify Functions backed by Neon
   (Postgres, Auth, Object Storage). Uses relative /api/* URLs so
   zero secret keys ever exist in the browser. */

async function request(path, options = {}) {
  const { headers: optHeaders, ...rest } = options;
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      ...(rest.body ? { "content-type": "application/json" } : {}),
      ...(optHeaders || {}),
    },
    ...rest,
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text ? { message: text.slice(0, 200) } : {};
  }
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data;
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
    return request("/api/auth/sign-out", { method: "POST" });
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

  me() {
    return request("/api/me");
  },

  saveMyProfile({ name, phone, country }) {
    return request("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ name, phone, country }),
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
