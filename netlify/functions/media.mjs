import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { badRequest, getStorageConfig } from "./_lib/env.mjs";

export default async (req) => {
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

    const bytes = await out.Body.transformToByteArray();
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": out.ContentType || "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    return badRequest(err.message || "Media not found.", 404);
  }
};
