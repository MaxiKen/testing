import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import { badRequest, getStorageConfig, json } from "./_lib/env.mjs";
import { requireAdmin } from "./_lib/auth.mjs";
import { rateLimit, rejectCrossOrigin } from "./_lib/guard.mjs";

export default async (req) => {
  const limited = rateLimit(req, { name: "upload", limit: 20, windowMs: 60 * 60 * 1000 });
  if (limited) return limited;
  const crossSite = rejectCrossOrigin(req);
  if (crossSite) return crossSite;

  if (req.method !== "POST") return badRequest("Method not allowed.", 405);

  const admin = await requireAdmin(req);
  if (admin.error) return admin.error;

  const storage = getStorageConfig();
  if (!storage.accessKeyId || !storage.secretAccessKey || !storage.endpoint) {
    return badRequest("Uploads aren't available right now. Please try again later.", 500);
  }

  const body = await req.json().catch(() => null);
  if (!body || !body.fileName || !body.dataBase64) {
    return badRequest("Provide fileName and dataBase64 in JSON body.");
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

    const safeName = String(body.fileName).replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `uploads/${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeName}`;
    const contentType = body.contentType || "application/octet-stream";
    const buffer = Buffer.from(body.dataBase64, "base64");

    const isVideo = contentType.startsWith("video/");
    const maxBytes = isVideo ? 6 * 1024 * 1024 : 3 * 1024 * 1024;
    if (buffer.length > maxBytes) {
      return badRequest(
        isVideo
          ? "Video exceeds the 6 MB upload limit. Please compress or use a shorter clip."
          : "Image exceeds the 3 MB upload limit. Please compress it before uploading.",
        413
      );
    }

    await client.send(
      new PutObjectCommand({
        Bucket: storage.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
      })
    );

    return json({
      ok: true,
      bucket: storage.bucket,
      key,
      url: `/api/media?key=${encodeURIComponent(key)}`,
      size: buffer.length,
      contentType,
    }, 201);
  } catch (err) {
    console.error(err);
    return badRequest("Upload failed.", 500);
  }
};
