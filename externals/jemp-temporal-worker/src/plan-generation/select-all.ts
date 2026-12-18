// Ganze Tabellen seitenweise laden (18.12.). PostgREST liefert je Abfrage
// höchstens max_rows Zeilen (lokal und Prod 1000) und schneidet still ab:
// exercise_environments hatte auf Prod 1015 Zeilen, 15 Ort-Zuordnungen fehlten
// dem Generator und dem Swap. Pure, auch von jemp-api gebündelt: hier NIE
// openai/zod/temporal importieren.

/** Seitengröße = max_rows. Größer darf sie nicht sein: dann käme jede Seite
 *  gekürzt zurück und das Laden endete nach der ersten. */
export const PAGE_SIZE = 1000

type PageResult<T> = { data: T[] | null; error: { message: string } | null }

/**
 * Lädt alle Seiten einer Abfrage. `page(from, to)` baut die Abfrage mit
 * `.range(from, to)` und einer eindeutigen Sortierung (Primärschlüssel) —
 * ohne Sortierung können Zeilen zwischen zwei Seiten fehlen oder doppelt kommen.
 * Ein Fehler auf irgendeiner Seite gibt `data: null` zurück, nie eine Teilmenge.
 */
export async function selectAll<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<PageResult<T>> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    const chunk = data ?? []
    rows.push(...chunk)
    if (chunk.length < PAGE_SIZE) return { data: rows, error: null }
  }
}
