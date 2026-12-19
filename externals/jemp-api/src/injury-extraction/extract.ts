// externals/jemp-api/src/injury-extraction/extract.ts
//
// Übersetzt eine Freitext-Verletzungsnotiz (de/en) via gpt-5.4-mini in
// strukturierte Kontraindikations-Tag-Vorschläge. Die gültigen Slugs kommen
// IMMER live aus der DB (contraindication_tags) — niemals hier als Enum
// hardcoded (Spec-Regel 2026-11-01-injury-constraints-design.md §1).
//
// Der Handler (index.ts) macht Auth + DB-Fetch + Fehler-Mapping; diese Datei
// ist die reine, testbare Logik: Prompt/Schema-Bau + Nachvalidierung.
import type OpenAI from 'openai'

export type ExtractionLanguage = 'de' | 'en'
export type ExtractionProposal = { tag_slug: string; mode: 'block' | 'light_only'; acute: boolean; reason: string }
export type ExtractionResult = {
  constraints: ExtractionProposal[]
  unmapped: string[] // erkannte Verletzungsinhalte ohne passenden Tag
  scheduling: string[] // erkannte Scheduling-Inhalte (werden gespiegelt, nicht verarbeitet)
  noise: string[]
}

const MODEL = 'gpt-5.4-mini'

function emptyResult(): ExtractionResult {
  return { constraints: [], unmapped: [], scheduling: [], noise: [] }
}

// System-Prompt (deutsch, handhabt de+en Notizen): Few-Shots sind wörtlich
// aus der Tag-Tabelle in docs/superpowers/specs/2026-11-01-injury-constraints-
// design.md §1 (Zeilen 64-80) übernommen — die dort NICHT gelistete 16.
// Tag-Erweiterung (grip_pulling_loaded, Migration 20261101130000) fließt nur
// über die live gefetchte validSlugs-Liste ein, ohne eigenes Few-Shot, um die
// "nur diese Section lesen"-Vorgabe nicht zu verletzen.
function buildSystemPrompt(validSlugs: string[], language: ExtractionLanguage): string {
  return `Du bist ein medizinisch vorsichtiger Assistent für eine Trainings-App. Nutzer:innen beschreiben in Freitext (Deutsch ODER Englisch) Verletzungen, Einschränkungen, manchmal auch Termine/Scheduling. Übersetze das in strukturierte Kontraindikations-Tags.

Ausgabesprache für ALLE Freitext-Felder (reason, unmapped, scheduling, noise): ${language === 'de' ? 'Deutsch' : 'Englisch'} — unabhängig davon, in welcher Sprache die Notiz geschrieben ist. Die Felder werden dem User in der App angezeigt.

Gültige Tags (verwende AUSSCHLIESSLICH diese Slugs, erfinde keine neuen):
${validSlugs.join(', ')}

Beispiele für Tag ↔ typische Verletzungsnotiz:
- deep_knee_flexion_loaded: Pistol Squat/tiefe Kniebeuge betroffen; „keine tiefen Kniebeugen", Meniskus
- jumping_landing: Box Jump/Depth Jump/Jump Squat betroffen; Patellasehne, Reha nach Kreuzband
- sprinting_max_velocity: Sprints/Flying Runs betroffen; Hamstring-Zerrung
- hamstring_high_speed_load: Nordics/schwere RDL/Sprint betroffen; „no nordics"
- overhead_pressing: Overhead Press/Push Press betroffen; Schulter-Luxation
- shoulder_end_range: Bankdrücken/Behind-neck/tiefe Dips betroffen; Schulter instabil, „kein Bankdrücken wegen Schulter"
- wrist_extension_loaded: Push-ups/Front Squat (Rack)/Handstand betroffen; Handgelenk gebrochen/geprellt
- spinal_flexion_loaded: schwere Sit-ups/Jefferson Curl betroffen; Bandscheibe
- spinal_compression_heavy: schwerer Back Squat/Deadlift betroffen; LWS, Skoliose
- hip_flexion_loaded_deep: tiefe Hocke/schwere Leg Raises betroffen; Hüft-Impingement
- adductor_loaded_stretch: Copenhagen/tiefer Cossack betroffen; Leiste
- ankle_lateral_stress: Lateral Bounds/Skater Jumps/COD betroffen; Bänderriss Sprunggelenk
- ankle_plantar_load_explosive: Pogos/Sprünge/schweres Wadenheben betroffen; Achillessehne
- elbow_extension_loaded: Skull Crusher/Dips betroffen; Ellenbogen
- spinal_rotation_loaded: Rotational Core/Med-Ball-Würfe mit Rotation betroffen; Bandscheibe, LWS
- knee_extension_loaded: Leg Extension/Wall Sit/Step-Ups/Kniebeugen/Ausfallschritte betroffen; Patellasehne, Jumper's Knee, Osgood-Schlatter, Kniescheibe, Kreuzband-Reha — bei Patellasehne/Jumper's Knee/Osgood/Kreuzband ZUSÄTZLICH jumping_landing
- spinal_extension_loaded: Hyperextensions/Rückenstrecker/Superman betroffen; Facettengelenke, Spondylolyse, Hohlkreuz-Schmerz
- kneeling_knee_pressure: Sprünge/Übungen aus dem Knien betroffen; Schleimbeutel am Knie, Kniescheibe, „kann nicht knien“

Regeln:
1. Ordne jedem erkannten Verletzungsinhalt so viele passende Tags zu wie nötig (ein Befund kann mehrere Tags auslösen, z. B. ein Handgelenksbruch kann wrist_extension_loaded UND bei Unterarmbeteiligung auch den Griff-/Zug-Tag auslösen, falls er in der gültigen Liste steht).
2. mode: 'block', wenn die Bewegung komplett ausgeschlossen werden muss; 'light_only', wenn nur schwere/explosive Ausführungen riskant sind, leichte Varianten aber vertretbar bleiben.
3. acute: true bei akuter Verletzung, laufender Reha oder sehr kürzlichem Vorfall; false bei chronisch/stabil/lange zurückliegend. Im Zweifel konservativ: akute/Reha-Formulierungen ("akut", "gerade operiert", "Reha läuft", "frisch") → acute:true UND mode:'block'.
4. reason: kurze eigene Zusammenfassung in der Ausgabesprache, kein Zitat der ganzen Notiz.
5. unmapped: Verletzungs-/Einschränkungsinhalte, die klar erkannt wurden, aber zu KEINEM gültigen Tag passen — als kurze Stichworte.
6. scheduling: Inhalte, die sich auf Termine/Verfügbarkeit/Wochentage/andere Sporttermine beziehen statt auf eine Verletzung — NICHT in Tags übersetzen, nur als Stichwort spiegeln.
7. noise: alles andere (Smalltalk, unklare Aussagen ohne Verletzungs- oder Terminbezug).
8. Kategorien ohne Treffer bleiben leere Arrays. Wenn die Notiz keinen Verletzungsinhalt enthält, bleibt "constraints" leer.`
}

// OpenAI Structured Outputs (response_format: json_schema, strict: true).
// tag_slug ist als Enum auf validSlugs beschränkt — die Nachvalidierung in
// extractInjuryConstraints greift zusätzlich, weil das Enum einen
// Truncation-Pfad (finish_reason: 'length', abgeschnittenes JSON) nicht
// schützt.
function buildResponseFormat(validSlugs: string[]) {
  return {
    type: 'json_schema' as const,
    json_schema: {
      name: 'injury_extraction',
      strict: true,
      schema: {
        type: 'object',
        properties: {
          constraints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tag_slug: { type: 'string', enum: validSlugs },
                mode: { type: 'string', enum: ['block', 'light_only'] },
                acute: { type: 'boolean' },
                reason: { type: 'string' },
              },
              required: ['tag_slug', 'mode', 'acute', 'reason'],
              additionalProperties: false,
            },
          },
          unmapped: { type: 'array', items: { type: 'string' } },
          scheduling: { type: 'array', items: { type: 'string' } },
          noise: { type: 'array', items: { type: 'string' } },
        },
        required: ['constraints', 'unmapped', 'scheduling', 'noise'],
        additionalProperties: false,
      },
    },
  }
}

export async function extractInjuryConstraints(
  note: string,
  validSlugs: string[],
  openai: OpenAI,
  signal?: AbortSignal,
  // Sprache der App-UI — bestimmt die Sprache der angezeigten Freitext-Felder
  // (reason/unmapped/scheduling), NICHT die akzeptierte Notiz-Sprache.
  language: ExtractionLanguage = 'en',
): Promise<ExtractionResult> {
  const trimmed = note.trim()
  if (!trimmed) return emptyResult()

  const completion = await openai.chat.completions.create(
    {
      model: MODEL,
      messages: [
        { role: 'system', content: buildSystemPrompt(validSlugs, language) },
        { role: 'user', content: trimmed },
      ],
      response_format: buildResponseFormat(validSlugs),
      // gpt-5.4-mini ist ein Reasoning-Modell; ohne diesen Parameter greift der
      // API-Default und die Reasoning-Tokens (komplett VOR dem ersten
      // Output-Token) dominierten die Latenz: p90 10,4s / max 11,9s gegen den
      // 12s-Timeout → 24% Ausfälle über 14 Tage (PostHog, 25.11.2026).
      // 'low' reicht hier: Freitext auf 18 Enum-Slugs mappen, mit 17 Few-Shots
      // im Prompt (knee_extension_loaded + spinal_extension_loaded seit 10.12.). Gegengetestet an 54 Notizen mit user-bestätigten Tags.
      reasoning_effort: 'low',
    },
    { signal },
  )

  const content = completion.choices[0]?.message?.content
  if (!content) throw new Error('injury-extraction: empty model response')

  // Wirft bei kaputtem/abgeschnittenem JSON — bewusst ungefangen, der Handler
  // mappt das auf 502 (fail-closed, kein stillschweigendes "keine Constraints").
  const parsed = JSON.parse(content) as ExtractionResult

  const validSlugSet = new Set(validSlugs)
  const constraints = (parsed.constraints ?? []).filter((c) => validSlugSet.has(c.tag_slug))

  return {
    constraints,
    unmapped: parsed.unmapped ?? [],
    scheduling: parsed.scheduling ?? [],
    noise: parsed.noise ?? [],
  }
}
