import { badRequest, json } from "./_lib/env.mjs";
import { requireUser } from "./_lib/auth.mjs";

export default async (req) => {
  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  const auth = await requireUser(req);
  if (auth.error) return auth.error;

  return json({
    ok: true,
    user: {
      id: auth.profile.user_id,
      email: auth.profile.email,
      name: auth.profile.full_name || auth.user.name || "",
      phone: auth.profile.phone || "",
      country: auth.profile.country || "Nigeria",
      role: auth.profile.role,
    },
  });
};
