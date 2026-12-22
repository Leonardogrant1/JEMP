import "server-only";

// Übungszahlen für die Startseite: einmal am Tag frisch aus der DB (ISR über fetch-revalidate).
// Fällt die DB aus, greifen die zuletzt bekannten Werte (Prod, 22.12.2026).
const FALLBACK = { total: 461, newLast30Days: 154 };
const REVALIDATE_SECONDS = 60 * 60 * 24;

export type ExerciseStats = typeof FALLBACK;

async function count(filter: string): Promise<number | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/exercises?select=id&is_live=eq.true${filter}`, {
      method: "HEAD",
      headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact" },
      next: { revalidate: REVALIDATE_SECONDS },
    });
    // Content-Range: 0-0/461 bzw. */461
    const n = Number(res.headers.get("content-range")?.split("/")[1]);
    return res.ok && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export async function getExerciseStats(): Promise<ExerciseStats> {
  // Auf den Tag gerundet, damit die URL (= Cache-Schlüssel) einen Tag lang gleich bleibt
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const [total, newLast30Days] = await Promise.all([count(""), count(`&created_at=gte.${since}`)]);
  // Lokale DB ohne Übungen (0) zählt als Ausfall
  if (!total) return FALLBACK;
  return {
    total,
    newLast30Days: newLast30Days ?? FALLBACK.newLast30Days,
  };
}
