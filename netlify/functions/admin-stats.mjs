import { neon } from "@neondatabase/serverless";
import { badRequest, getDatabaseUrl, json } from "./_lib/env.mjs";
import { ensureUserProfilesTable, requireAdmin } from "./_lib/auth.mjs";
import { ensureOnce } from "./_lib/db.mjs";

export default async (req) => {
  if (req.method !== "GET") return badRequest("Method not allowed.", 405);

  const admin = await requireAdmin(req);
  if (admin.error) return admin.error;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return badRequest("DATABASE_URL is not configured.", 500);

  const sql = neon(dbUrl);
  try {
    /* All four tables, once per instance rather than four DDL round trips on
       every dashboard load. */
    await ensureOnce("admin_stats_schema", async () => {
      await ensureUserProfilesTable(sql);
      await sql`
        CREATE TABLE IF NOT EXISTS apartments (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          location TEXT,
          price_per_night NUMERIC,
          bedrooms INT,
          bathrooms INT,
          max_guests INT,
          data JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS bookings (
          id TEXT PRIMARY KEY,
          reference TEXT UNIQUE NOT NULL,
          apartment_id TEXT NOT NULL,
          guest_name TEXT NOT NULL,
          guest_email TEXT NOT NULL,
          guest_phone TEXT,
          check_in DATE NOT NULL,
          check_out DATE NOT NULL,
          guests INT NOT NULL DEFAULT 1,
          total_amount NUMERIC,
          status TEXT NOT NULL DEFAULT 'pending',
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    });

    const [summary] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed'))::int AS total_bookings,
        COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_bookings,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_bookings,
        COUNT(*) FILTER (WHERE status = 'checked_in')::int AS checked_in_bookings,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_bookings,
        COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled_bookings,
        COALESCE(SUM(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')), 0)::float AS total_revenue,
        COALESCE(AVG(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed') AND total_amount IS NOT NULL), 0)::float AS avg_booking_value
      FROM bookings
    `;

    const [aptCount] = await sql`SELECT COUNT(*)::int AS total_apartments FROM apartments`;
    const [userCount] = await sql`SELECT COUNT(*)::int AS total_users FROM user_profiles`;

    const monthly = await sql`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
        COUNT(*) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed'))::int AS bookings,
        COALESCE(SUM(total_amount) FILTER (WHERE status IN ('confirmed', 'checked_in', 'completed')), 0)::float AS revenue
      FROM bookings
      WHERE created_at >= NOW() - INTERVAL '6 months'
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    const topApartments = await sql`
      SELECT
        b.apartment_id,
        COALESCE(a.title, b.apartment_id) AS title,
        COUNT(*) FILTER (WHERE b.status IN ('confirmed', 'checked_in', 'completed'))::int AS bookings,
        COALESCE(SUM(b.total_amount) FILTER (WHERE b.status IN ('confirmed', 'checked_in', 'completed')), 0)::float AS revenue
      FROM bookings b
      LEFT JOIN apartments a ON a.id = b.apartment_id
      GROUP BY b.apartment_id, a.title
      ORDER BY revenue DESC, bookings DESC
      LIMIT 6
    `;

    const recentUsers = await sql`
      SELECT user_id, email, full_name, role, created_at
      FROM user_profiles
      ORDER BY created_at DESC
      LIMIT 10
    `;

    return json({
      ok: true,
      totals: {
        ...summary,
        total_apartments: aptCount.total_apartments,
        total_users: userCount.total_users,
      },
      monthly,
      topApartments,
      recentUsers,
    });
  } catch (err) {
    console.error(err);
    return badRequest("Failed to load analytics.", 500);
  }
};
