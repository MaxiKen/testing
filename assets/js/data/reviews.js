/* Live guest reviews loaded from Neon Postgres via /api/reviews. */
function normalizeReview(row) {
  return {
    id: row.id,
    apartmentId: row.apartment_id || "",
    guestName: row.author_name || "Guest",
    rating: Number(row.rating || 5),
    date: row.created_at ? String(row.created_at).slice(0, 10) : "",
    comment: row.comment || "",
  };
}

async function fetchReviews() {
  try {
    const signal = typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(9000) : undefined;
    const res = await fetch("/api/reviews", { cache: "no-store", signal });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.reviews) ? data.reviews.map(normalizeReview) : [];
  } catch {
    return [];
  }
}

export const REVIEWS = await fetchReviews();
