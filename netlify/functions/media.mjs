import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { badRequest, getStorageConfig } from "./_lib/env.mjs";
import { rateLimit } from "./_lib/guard.mjs";

export default async (req) => {
  const limited = rateLimit(req, { name: "media", limit: 300, windowMs: 60 * 1000 });
  if (limited) return limited;

  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  const storage = getStorageConfig();
  if (!storage.accessKeyId || !storage.secretAccessKey || !storage.endpoint) {
    return badRequest("Object storage credentials are not configured.", 500);
  }

  const url = new URL(req.url);
  const key = url.searchParams.get("key") || "";
  if (!key || !key.startsWith("uploads/") || key.includes("..")) {
    return badRequest("Invalid media key.", 400);
  }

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

    const out = await client.send(
      new GetObjectCommand({
        Bucket: storage.bucket,
        Key: key,
      })
    );

    /* Only ever serve real media. Anything else (HTML, SVG, unknown types) is
       forced to a download so an uploaded file can never run as page content
       on our own domain. */
    const ALLOWED = new Set([
      "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif",
      "video/mp4", "video/webm", "video/quicktime",
    ]);
    const rawType = String(out.ContentType || "").split(";")[0].trim().toLowerCase();
    const isMedia = ALLOWED.has(rawType);

    const bytes = await out.Body.transformToByteArray();
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": isMedia ? rawType : "application/octet-stream",
        ...(isMedia ? {} : { "content-disposition": "attachment" }),
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error(err);
    return badRequest("Media not found.", 404);
  }
};
