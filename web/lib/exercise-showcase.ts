import "server-only";
import fallback from "@/lib/exercise-showcase.json";

// Karussell der Übungs-Thumbnails auf der Startseite. Die Auswahl ist fest (Slugs aus
// exercise-showcase.json, keine eingebrannten Namen, keine KI-Bilder); Bild und Name
// kommen einmal am Tag frisch aus der DB, damit ersetzte Thumbnails nachziehen.
// Ohne Prod-DB (lokal, Ausfall) greifen die Kopien unter public/images/exercises/.
const REVALIDATE_SECONDS = 60 * 60 * 24;

export type ShowcaseExercise = { slug: string; name: string; src: string };

const local = (fallback as { slug: string; name: string }[]).map((e) => ({
  ...e,
  src: `/images/exercises/${e.slug}.jpg`,
}));

export async function getExerciseShowcase(): Promise<ShowcaseExercise[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Lokales Supabase hat die Bilddateien nicht, darum nur gegen die gehostete DB
  if (!url?.startsWith("https://") || !key) return local;
  try {
    const slugs = local.map((e) => e.slug).join(",");
    const res = await fetch(
      `${url}/rest/v1/exercises?select=slug,name,thumbnail_storage_path&is_live=eq.true&thumbnail_storage_path=not.is.null&slug=in.(${slugs})`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, next: { revalidate: REVALIDATE_SECONDS } },
    );
    if (!res.ok) return local;
    const rows = (await res.json()) as { slug: string; name: string; thumbnail_storage_path: string }[];
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    // Reihenfolge der festen Auswahl beibehalten; ausgemusterte Übungen fallen raus
    const live = local.flatMap((e) => {
      const row = bySlug.get(e.slug);
      return row ? [{ slug: e.slug, name: row.name, src: `${url}/storage/v1/object/public/exercises/${row.thumbnail_storage_path}` }] : [];
    });
    return live.length >= 12 ? live : local;
  } catch {
    return local;
  }
}
