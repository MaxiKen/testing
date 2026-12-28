/* Serves uploaded photos and videos from Neon Object Storage.

   Why this exists rather than a public bucket URL: the bucket stays private, the
   file is only ever served under our own domain, and the content type is checked
   here — an uploaded .html or .svg can never run as a page.

   Three things it does properly now:

   1. Range requests. A <video> seeks by asking for bytes=…; without this the
      browser had to download the whole clip before it could play or skip.
   2. ETag / 304. A revalidation costs a header exchange instead of the bytes.
   3. Key validation before anything else, so a malformed key is a 400 and never
      reaches the storage client (no configuration needed to answer it). */
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { badRequest, getStorageConfig } from "./_lib/env.mjs";
import { rateLimit } from "./_lib/guard.mjs";

const ALLOWED = new Set([
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif",
  "video/mp4", "video/webm", "video/quicktime",
]);

/* A storage key is a path inside the uploads/ prefix and nothing else: no
   absolute paths, no empty segments, no traversal, no control characters. */
export function isValidKey(key) {
  const value = String(key || "").trim();
  if (!value.startsWith("uploads/")) return false;
  if (value.length > 400) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.includes("..") || value.includes("//") || value.includes("\\")) return false;
  return /^uploads\/[\w./-]+$/.test(value);
}

/* "bytes=0-1023", "bytes=1024-", "bytes=-2048" → an HTTP Range header we can pass
   on, or "" when the request is a plain GET (or asks for something impossible). */
export function parseRange(header) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!match) return "";
  const [, start, end] = match;
  if (!start && !end) return "";
  if (!start) return `bytes=-${end}`;
  if (!end) return `bytes=${start}-`;
  if (Number(end) < Number(start)) return "";
  return `bytes=${start}-${end}`;
}

export default async (req) => {
  const limited = rateLimit(req, { name: "media", limit: 300, windowMs: 60 * 1000 });
  if (limited) return limited;

  if (req.method !== "GET" && req.method !== "HEAD") return badRequest("Method not allowed.", 405);

  const url = new URL(req.url);
  const key = url.searchParams.get("key") || "";
  if (!isValidKey(key)) return badRequest("Invalid media key.", 400);

  const storage = getStorageConfig();
  if (!storage.accessKeyId || !storage.secretAccessKey || !storage.endpoint) {
    return badRequest("Uploads aren't available right now. Please try again later.", 500);
  }

  const range = parseRange(req.headers.get("range"));

  try {
    const client = new S3Client({
      region: storage.region,
      endpoint: storage.endpoint,
      credentials: {
        accessKeyId: storage.accessKeyId,
        secretAccessKey: storage.secretAccessKey,
      },
      forcePathStyle: true,
    });

    const out = await client.send(new GetObjectCommand({
      Bucket: storage.bucket,
      Key: key,
      ...(range ? { Range: range } : {}),
    }));

    const rawType = String(out.ContentType || "").split(";")[0].trim().toLowerCase();
    const isMedia = ALLOWED.has(rawType);
    const etag = out.ETag ? String(out.ETag).replace(/^"|"$/g, "") : "";

    /* A cached copy is still current: answer with the headers and no body. */
    const inm = (req.headers.get("if-none-match") || "").replace(/^W\//, "").replace(/"/g, "");
    if (etag && inm && inm === etag) {
      return new Response(null, {
        status: 304,
        headers: { etag: `"${etag}"`, "cache-control": "public, max-age=31536000, immutable" },
      });
    }

    const bytes = await out.Body.transformToByteArray();
    const partial = Boolean(range) && out.ContentRange;

    const headers = {
      "content-type": isMedia ? rawType : "application/octet-stream",
      ...(isMedia ? {} : { "content-disposition": "attachment" }),
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cache-control": "public, max-age=31536000, immutable",
      "accept-ranges": "bytes",
      ...(etag ? { etag: `"${etag}"` } : {}),
      ...(partial ? { "content-range": String(out.ContentRange) } : {}),
    };

    return new Response(req.method === "HEAD" ? null : bytes, { status: partial ? 206 : 200, headers });
  } catch (err) {
    if (err?.name === "NoSuchKey" || err?.$metadata?.httpStatusCode === 404) {
      return badRequest("Media not found.", 404);
    }
    console.error(err);
    return badRequest("Media not found.", 404);
  }
};
