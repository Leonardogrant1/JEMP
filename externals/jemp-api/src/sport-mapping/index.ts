// POST /api/sport-mapping — ordnet eine Freitext-Sportart (Chat-Onboarding)
// einem sports.slug und/oder einer athletic_group zu. Dünner Handler nach dem
// Muster von injury-extraction/index.ts: Auth + Live-Fetch der Sportarten
// (fail-closed via must()) + Delegation an extract.ts.
import type { Request, Response } from 'express'
import { createClient } from '@supabase/supabase-js'
import OpenAI from 'openai'
import { mapSport, type SportRow } from './extract'

// Server-Abbruch nach 25 s (wie injury-extraction); der Client bricht früher
// ab (lib/sport-mapping.ts, 15 s) und nutzt dann die Gruppenauswahl.
const MAPPING_TIMEOUT_MS = 25_000

function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as T
}

export async function sportMappingHandler(req: Request, res: Response): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return }

  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) { res.status(401).json({ error: 'Unauthorized' }); return }

  const body = (req.body ?? {}) as { text?: unknown; language?: unknown }
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (text.length < 1 || text.length > 80) { res.status(400).json({ error: 'text must be 1..80 characters' }); return }
  if (body.language !== 'de' && body.language !== 'en') { res.status(400).json({ error: "language must be 'de' or 'en'" }); return }

  try {
    // Fallback-Zeilen (group_*) und 'other' sind nie als sport_slug wählbar.
    const sportsRes = await supabase
      .from('sports')
      .select('slug, athletic_group, name_i18n')
      .eq('is_group_fallback', false)
      .neq('slug', 'other')
    const sports = must(sportsRes, 'sports') as SportRow[]

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! })
    const signal = AbortSignal.timeout(MAPPING_TIMEOUT_MS)
    const result = await mapSport(openai, text, body.language, sports, signal)

    res.json(result)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('sport-mapping: failed', message)
    res.status(502).json({ error: 'Mapping failed' })
  }
}
