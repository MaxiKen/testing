/* Frontend API client for Netlify Functions backed by Neon
   (Postgres, Auth, Object Storage). Uses relative /api/* URLs so
   zero secret keys ever exist in the browser. */

async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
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
    const qs = reference
      ? `reference=${encodeURIComponent(reference)}`
      : `email=${encodeURIComponent(email)}`;
    return request(`/api/bookings?${qs}`);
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

  uploadFile({ fileName, contentType, dataBase64 }) {
    return request("/api/upload", {
      method: "POST",
      body: JSON.stringify({ fileName, contentType, dataBase64 }),
    });
  },
};
