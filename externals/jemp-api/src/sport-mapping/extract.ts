// externals/jemp-api/src/sport-mapping/extract.ts
//
// Ordnet eine Freitext-Sportart (Chat-Onboarding) via gpt-5.4-mini einem
// sports.slug und/oder einer athletic_group zu. Die gültigen Slugs kommen
// live aus der DB (index.ts); die 7 Gruppen sind hier lokal definiert, weil
// jemp-api nicht aus constants/ der App importieren kann.
//
// Der Handler (index.ts) macht Auth + DB-Fetch + Fehler-Mapping; diese Datei
// ist die reine, testbare Logik: Prompt/Schema-Bau + Nachvalidierung.
import type OpenAI from 'openai'

export const ATHLETIC_GROUPS = [
  'combat_striking',
  'combat_hybrid',
  'combat_grappling',
  'sprint_field',
  'jump_court',
  'racket_throw',
  'general',
] as const
export type AthleticGroup = (typeof ATHLETIC_GROUPS)[number]
export type SportMappingLanguage = 'de' | 'en'
// name_i18n: Anzeigenamen — Slugs allein sind mehrdeutig (football = American Football, soccer = Fußball)
export type SportRow = { slug: string; athletic_group: string; name_i18n?: Record<string, string> | null }
export type SportMappingResult = { sport_slug: string | null; athletic_group: AthleticGroup | null }

const MODEL = 'gpt-5.4-mini'

// Gruppen-Beschreibungen = Spalte "Schwerpunkt" aus Spec §6.
const GROUP_DESCRIPTIONS: Record<AthleticGroup, string> = {
  combat_striking: 'striking combat sports (boxing, kickboxing, karate, taekwondo, muay thai) — rotational, lateral, reactive footwork, upper-body striking',
  combat_hybrid: 'hybrid combat sports (MMA, combat sambo, pankration, kudo) — rotational + horizontal, pressure and pulling, explosiveness standing and from low positions',
  combat_grappling: 'grappling combat sports (wrestling, judo, BJJ, sambo) — horizontal, hip extension, pulling, explosiveness from low positions, isometrics',
  sprint_field: 'sprint and field sports (soccer, American football, rugby, hockey, ice hockey, sprinting) — horizontal, sprint, lateral',
  jump_court: 'jumping and court sports (basketball, volleyball, handball, gymnastics, jumping) — vertical, reactive',
  racket_throw: 'racket and throwing sports (tennis, badminton, squash, padel, table tennis, baseball, golf, throwing) — rotational, lateral, upper body',
  general: 'general / endurance / strength sports (running, cycling, swimming, triathlon, climbing, powerlifting, weightlifting, crossfit, bodybuilding) — balanced',
}

function buildSystemPrompt(sports: SportRow[], language: SportMappingLanguage): string {
  const list = sports.map((s) => {
    const names = [...new Set(Object.values(s.name_i18n ?? {}).filter(Boolean))]
    return names.length > 0 ? `${s.slug} = ${names.join(' / ')} (${s.athletic_group})` : `${s.slug} (${s.athletic_group})`
  }).join('\n')
  const groups = ATHLETIC_GROUPS.map((g) => `- ${g}: ${GROUP_DESCRIPTIONS[g]}`).join('\n')
  return `You map a sport the user typed into a training app's onboarding to one sport slug from a fixed list and/or one athletic group. The text may be in any language (the app language is ${language === 'de' ? 'German' : 'English'}), may contain typos and abbreviations (e.g. "BJJ", "MT").

Valid sports (slug = display names (group)) — match against the display names, not the slug:
${list}

Athletic groups:
${groups}

Rules:
1. If the text clearly names one of the listed sports, return its slug and that sport's group.
2. If it is clearly a sport but NOT in the list, return sport_slug null and the best-fitting athletic group (use the group descriptions above).
3. If it is not a sport at all (nonsense, a name, small talk), return both null.
4. Never invent slugs; sport_slug must be one of the list or null.
5. "Fußball" / "Fussball" / association football is soccer. "American football", "Ami-Football", "NFL" are American Football.
6. Leagues and positions count as their sport (e.g. "NFL" → American football, "NBA" → basketball).`
}

function buildResponseFormat(sports: SportRow[]) {
  return {
    type: 'json_schema' as const,
    json_schema: {
      name: 'sport_mapping',
      strict: true,
      schema: {
        type: 'object',
        properties: {
          sport_slug: { type: ['string', 'null'], enum: [...sports.map((s) => s.slug), null] },
          athletic_group: { type: ['string', 'null'], enum: [...ATHLETIC_GROUPS, null] },
        },
        required: ['sport_slug', 'athletic_group'],
        additionalProperties: false,
      },
    },
  }
}

// Reine Nachvalidierung: ein Slug muss in der übergebenen Liste (ohne Fallback-
// Zeilen/'other') stehen, dann gewinnt dessen Gruppe über die gemeldete.
// Unbekannter Slug → null, gültige Gruppe bleibt erhalten.
export function reconcile(
  raw: { sport_slug?: unknown; athletic_group?: unknown },
  sports: SportRow[],
): SportMappingResult {
  const bySlug = new Map(sports.map((s) => [s.slug, s.athletic_group]))
  const slug = typeof raw.sport_slug === 'string' ? raw.sport_slug : null
  const slugGroup = slug ? bySlug.get(slug) : undefined
  if (slug && slugGroup && (ATHLETIC_GROUPS as readonly string[]).includes(slugGroup)) {
    return { sport_slug: slug, athletic_group: slugGroup as AthleticGroup }
  }
  const group = typeof raw.athletic_group === 'string' && (ATHLETIC_GROUPS as readonly string[]).includes(raw.athletic_group)
    ? (raw.athletic_group as AthleticGroup)
    : null
  return { sport_slug: null, athletic_group: group }
}

export async function mapSport(
  openai: OpenAI,
  text: string,
  language: SportMappingLanguage,
  sports: SportRow[],
  signal?: AbortSignal,
): Promise<SportMappingResult> {
  const completion = await openai.chat.completions.create(
    {
      model: MODEL,
      messages: [
        { role: 'system', content: buildSystemPrompt(sports, language) },
        { role: 'user', content: text.trim() },
      ],
      response_format: buildResponseFormat(sports),
      // Reasoning-Modell: 'low' hält die Latenz klein (gleiche Begründung wie
      // injury-extraction), die Aufgabe ist reines Enum-Mapping.
      reasoning_effort: 'low',
    },
    { signal },
  )

  const content = completion.choices[0]?.message?.content
  if (!content) throw new Error('sport-mapping: empty model response')

  // Wirft bei kaputtem JSON — bewusst ungefangen, Handler mappt auf 502.
  return reconcile(JSON.parse(content) as Record<string, unknown>, sports)
}
