/* Shared environment & response helpers for Netlify Functions.
   Supports NEON_AWS_* (Netlify, where AWS_* is reserved) and falls back
   to AWS_* for local development with .env.local. */

export function getDatabaseUrl() {
  return process.env.DATABASE_URL || "";
}

export function getAuthConfig() {
  return {
    baseUrl: (process.env.NEON_AUTH_BASE_URL || "").replace(/\/+$/, ""),
    jwksUrl: process.env.NEON_AUTH_JWKS_URL || "",
  };
}

export function getStorageConfig() {
  return {
    accessKeyId: process.env.NEON_AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.NEON_AWS_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY || "",
    region: process.env.NEON_AWS_REGION || process.env.AWS_REGION || "us-east-1",
    endpoint: process.env.NEON_AWS_ENDPOINT_URL_S3 || process.env.AWS_ENDPOINT_URL_S3 || "",
    bucket: process.env.NEON_STORAGE_BUCKET || "uploads",
  };
}

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

export function badRequest(message, status = 400) {
  return json({ ok: false, error: message }, status);
}
