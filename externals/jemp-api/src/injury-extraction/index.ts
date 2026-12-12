// POST /api/injury-extraction — übersetzt eine Freitext-Verletzungsnotiz via
// gpt-5.4-mini in Kontraindikations-Tag-Vorschläge (Task 1, Plan B Intake).
// Dünner Handler: Auth (Muster src/index.ts:44-56) + Live-Fetch der gültigen
// Slugs (contraindication_tags, must()-Muster aus swap-route/index.ts:24-27,
// fail-closed) + Delegation an die reine Logik in extract.ts.
import type { Request, Response } from 'express'
import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'
import { extractInjuryConstraints } from './extract'

// 12s schnitten mitten durch den Latenz-Tail des Modell-Calls (p90 10,4s bei
// 107 Erfolgen) und killten 24% der Extraktionen. Muss UNTER dem
// Client-Timeout (lib/injury-constraints.ts) bleiben, damit der User den
// sauberen 502 samt Fallback sieht statt eines nackten fetch-Abbruchs.
const EXTRACTION_TIMEOUT_MS = 25_000

// must()-Muster (kopiert aus swap-route/index.ts:24-27): ungeprüfte Supabase-
// Fehler dürfen nie wie "keine Tags" aussehen (fail-closed, wirft statt `?? []`).
function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as T
}

export async function injuryExtractionHandler(req: Request, res: Response): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return }

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) { res.status(401).json({ error: 'Unauthorized' }); return }

  const note = (req.body as { note?: unknown } | undefined)?.note
  if (typeof note !== 'string') { res.status(400).json({ error: 'note must be a string' }); return }
  // UI-Sprache der App für die angezeigten Freitext-Felder; alles außer 'de'
  // (auch fehlend — ältere App-Versionen senden das Feld nicht) → 'en'.
  const language = (req.body as { language?: unknown }).language === 'de' ? 'de' : 'en'

  try {
    const tagsRes = await supabase.from('contraindication_tags').select('slug')
    const tagRows = must(tagsRes, 'contraindication_tags')
    const validSlugs = (tagRows ?? []).map((r) => r.slug as string)

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! })
    // Review Fix 2 (round 1): EIN Signal für den 12s-Server-Timeout, direkt in
    // den OpenAI-Call durchgereicht (extract.ts) — bricht den HTTP-Request
    // beim Timeout tatsächlich ab, statt ihn im Hintergrund weiterlaufen zu
    // lassen (Cost-Leak). Kein separater Race-Wrapper mehr nötig: der
    // abgebrochene Call lehnt die Promise selbst ab.
    const signal = AbortSignal.timeout(EXTRACTION_TIMEOUT_MS)
    const result = await extractInjuryConstraints(note, validSlugs, openai, signal, language)

    res.json(result)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('injury-extraction: failed', message)
    res.status(502).json({ error: 'Extraction failed' })
  }
}
