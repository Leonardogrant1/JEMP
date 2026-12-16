// v2 training-session step: LLM fills a FIXED block structure from per-block
// pools; a pure validator + retry loop guarantees the structure survives.

import { z } from 'zod'
import { AMRAP_BLOCK_TYPES, STRENGTH_BLOCK_TYPES } from './pool'
import { zodResponseFormat } from 'openai/helpers/zod'
import type OpenAI from 'openai'
import type { FinalWorkout, PlacedDay } from '../week-layout'
import { COMPACT_SESSION_THRESHOLD_MINUTES } from '../week-layout-constants'
import type { PlannedSessionLike } from './build-speed-session'
import { buildConditioningFinisherBlock } from './build-simple-sessions'
import { trainingSessionDescription, trainingSessionTitle } from './session-title'
import { V2_SESSION_PROMPT } from './v2-prompts'
import { applyDosingRules, RULE_DOSED_BLOCK_TYPES, type DosingContext } from './apply-dosing'
import type { DosingMode } from './dosing'
import { applyWeekVariation, dedupeWithinBlocks, type PlyoMeta } from './week-variation'
import { capWarmupHolds, enforceCooldownOrder, placeWarmupStatics, type MobilityMeta } from './frame-mobility'
import { applyLoads, type LoadContext } from './load'
import { overcomingPoolLine, settleStrengthAdditions, withoutUsedOvercoming, type StrengthAdditionMeta } from './strength-additions'

function toEnum(values: string[]): z.ZodTypeAny {
  const unique = [...new Set(values)].filter(Boolean)
  if (unique.length === 0) return z.string()
  return z.enum(unique as [string, ...string[]])
}

export function buildV2SessionSchema(blockTypes: string[], exerciseSlugs: string[]) {
  const dynExercise = z.object({
    exercise_slug: toEnum(exerciseSlugs),
    order_index: z.number(),
    notes: z.string(),
    target_sets: z.number(),
    target_reps_min: z.number(),
    target_reps_max: z.number(),
    target_duration_seconds: z.number(),
    target_distance_meters: z.number(),
    target_rest_seconds: z.number(),
    target_load_type: z.enum(['bodyweight', 'kg', 'rpe', 'pace']),
    target_load_value: z.number(),
  })
  return z.object({
    name: z.string(),
    mode_slug: z.enum(['full', 'reduced', 'activation', 'recovery']),
    estimated_duration_minutes: z.number(),
    day_of_week: z.number(),
    order_index: z.number(),
    session_type: z.literal('training'),
    description: z.string(),
    pause_between_sets: z.number(),
    blocks: z.array(z.object({
      block_type: toEnum(blockTypes),
      order_index: z.number(),
      focused_category_slug: z.string(),
      exercises: z.array(dynExercise),
    })).min(blockTypes.length),
  })
}

/** Pattern-Anforderung eines Kraftblocks (Spec 2026-10-10 §1.2) in Validator-
 *  Sicht; über die Activity-Grenze reisen die slugs als string[] (V2SessionContext). */
export type PatternRequirement = {
  block_type: string; pattern: string; emphasis: 'heavy' | 'normal'; slugs: Set<string>
  planeFocus?: 'frontal' | 'transverse'; planeSlugs?: string[]
}

/** LLM-Dosierungsfelder, soweit der Validator sie prüft (Dosierungs-Härtung
 *  QA 11.10.): Prompt-Anweisungen allein ließen Lasten (@0 kg) und ganze
 *  Dosierungen (lateral_shuffle 5×nichts) regelmäßig weg. */
type DosedExercise = {
  exercise_slug: string
  target_reps_max?: number
  target_duration_seconds?: number
  target_distance_meters?: number
  target_load_type?: string
  target_load_value?: number
}

export function findV2Violations(
  session: { blocks: Array<{ block_type: string; exercises: DosedExercise[] }> },
  pools: Map<string, { slugs: Set<string> }>,
  expectedBlocks: string[],
  patternReqs: PatternRequirement[] = [],
  checks: {
    warmupCnsSlugs?: string[]
    measurementBySlug?: Record<string, string>
    /** Rahmen-Mindestumfang (QA 11.10., v1-Parität): Floor unterhalb der
     *  Prompt-Vorgabe (4–6 bzw. 3–5), damit der Retry nicht ständig feuert. */
    minWarmup?: number
    minCooldown?: number
    /** Blöcke, deren Sätze/Wdh./Sekunden die Regel-Dosierung überschreibt
     *  (02.12.): dort sind falsche Einheiten oder eine fehlende Dosis kein
     *  Grund für einen zweiten Versuch. Fehlt = alles wird geprüft. */
    ruleDosedBlocks?: Set<string>
  } = {},
): string[] {
  const violations: string[] = []
  const seen = session.blocks.map((b) => b.block_type)

  for (const expected of expectedBlocks) {
    const count = seen.filter((bt) => bt === expected).length
    if (count === 0) violations.push(`Block "${expected}" fehlt`)
    if (count > 1) violations.push(`Block "${expected}" kommt ${count}× vor (erlaubt: genau 1×)`)
  }
  for (const b of session.blocks) {
    if (!expectedBlocks.includes(b.block_type)) {
      violations.push(`Unerwarteter Block "${b.block_type}"`)
      continue
    }
    if (b.exercises.length === 0) violations.push(`Block "${b.block_type}" ist leer (empty)`)
    const pool = pools.get(b.block_type)
    for (const e of b.exercises) {
      if (pool && !pool.slugs.has(e.exercise_slug)) {
        violations.push(`"${e.exercise_slug}" ist nicht im Pool von Block "${b.block_type}"`)
      }
      const m = checks.measurementBySlug?.[e.exercise_slug]
      // Regel-dosiert: die Regel setzt Wdh. bzw. Sekunden selbst. Ausnahme
      // sind Distanz-Übungen und alles, woran das LLM Meter geschrieben hat —
      // beides überspringt applyDosingRules.
      const overwritten = (checks.ruleDosedBlocks?.has(b.block_type) ?? false)
        && m !== 'distance' && !((e.target_distance_meters ?? 0) > 0)
      // Dosierungs-Härtung (QA 11.10.): jede Übung braucht eine echte Dosis —
      // Platzhalter (0/-1) zählen nicht.
      const dosed = (e.target_reps_max ?? 0) > 0 || (e.target_duration_seconds ?? 0) > 0 || (e.target_distance_meters ?? 0) > 0
      if (!dosed && !overwritten) {
        violations.push(`"${e.exercise_slug}" in Block "${b.block_type}" hat keine Dosierung — setze target_reps_min/max ODER target_duration_seconds ODER target_distance_meters`)
      }
      // Lasten setzt der Code (03.12.) — eine „0 kg" des LLM ist kein Grund
      // für einen zweiten Versuch mehr; fixInvalidLoads räumt den Rest auf.
      // Mess-Typ (QA 11.10.): der Katalog kennt die richtige Einheit — ein
      // Stretch als "1×1 Rep" oder ein A-Skip als "2 Reps" ist ein Mess-Typ-
      // Fehler, keine Geschmacksfrage. reps_or_duration bleibt frei.
      if (overwritten) continue
      if (m === 'duration' && !((e.target_duration_seconds ?? 0) > 0)) {
        violations.push(`"${e.exercise_slug}" in Block "${b.block_type}" ist eine Dauer-Übung — setze target_duration_seconds (Sekunden), nicht Wiederholungen`)
      } else if (m === 'distance' && !((e.target_distance_meters ?? 0) > 0)) {
        violations.push(`"${e.exercise_slug}" in Block "${b.block_type}" ist eine Distanz-Übung — setze target_distance_meters (Meter)`)
      } else if (m === 'reps' && !((e.target_reps_max ?? 0) > 0)) {
        violations.push(`"${e.exercise_slug}" in Block "${b.block_type}" ist eine Wiederholungs-Übung — setze target_reps_min/max`)
      }
    }
  }
  // Block-Obergrenze (QA 11.10., programmatisch): Content-Blöcke tragen
  // geforderte Muster + 1 Ergänzung, sonst 2 — gegen Zeitbudget-Überläufe.
  // Rahmen (warmup/cooldown) hat eigene Min-Regeln, Sprint/Conditioning sind
  // deterministisch gebaut bzw. eigenständig dosiert.
  const MAX_EXEMPT = new Set(['warmup', 'cooldown', 'sprint', 'conditioning'])
  for (const b of session.blocks) {
    if (MAX_EXEMPT.has(b.block_type)) continue
    const patternCount = patternReqs.filter((r) => r.block_type === b.block_type).length
    const maxExercises = Math.max(2, patternCount + 1)
    if (b.exercises.length > maxExercises) {
      violations.push(`Block "${b.block_type}" hat ${b.exercises.length} Übungen — höchstens ${maxExercises} verschreiben`)
    }
  }
  // Rahmen-Mindestumfang (QA 11.10.): 2 Übungen Warmup vor schwerem Pressen
  // sind zu dünn — v1 gab 4 (full) vor, hier der Validator-Floor darunter.
  for (const [bt, min] of [['warmup', checks.minWarmup], ['cooldown', checks.minCooldown]] as const) {
    if (!min) continue
    const blk = session.blocks.find((b) => b.block_type === bt)
    if (blk && blk.exercises.length > 0 && blk.exercises.length < min) {
      violations.push(`${bt === 'warmup' ? 'Warmup' : 'Cooldown'} hat nur ${blk.exercises.length} Übung(en) — mindestens ${min} verschreiben`)
    }
  }
  // CNS-Mikro-Dosis (QA 11.10.): der Prompt fordert sie, das LLM vergaß sie in
  // 3/3 Sessions — leere Kandidatenliste (Datenloch oder Speed-Vortag) → kein Check.
  const cns = checks.warmupCnsSlugs ?? []
  if (cns.length > 0) {
    const warmup = session.blocks.find((b) => b.block_type === 'warmup')
    if (warmup && !warmup.exercises.some((e) => cns.includes(e.exercise_slug))) {
      violations.push(`Warmup ohne CNS-Mikro-Dosis — füge 1 Übung hinzu aus: ${cns.slice(0, 8).join(', ')}`)
    }
  }
  // Spec 2026-10-10 §1.2: jedes geforderte Kraftmuster ist mit ≥1 Übung aus
  // seinem Pattern-Pool vertreten (fehlende Blöcke werden oben schon gemeldet).
  for (const req of patternReqs) {
    const b = session.blocks.find((x) => x.block_type === req.block_type)
    if (!b) continue
    if (!b.exercises.some((e) => req.slugs.has(e.exercise_slug))) {
      violations.push(`Block "${req.block_type}": kein ${req.pattern} vertreten — wähle 1 Übung aus: ${[...req.slugs].slice(0, 12).join(', ')}`)
    }
  }
  return violations
}

/** Mess-Typ-Marker für Pool-Zeilen (QA 11.10.): (s) = Sekunden, (m) = Meter —
 *  damit das LLM die Einheit nicht aus dem Slug-Namen raten muss. */
export function withMeasurementMarkers(slugs: string[], measurementBySlug: Record<string, string>): string {
  return slugs.map((s) => {
    const m = measurementBySlug[s]
    return m === 'duration' ? `${s} (s)` : m === 'distance' ? `${s} (m)` : s
  }).join(', ')
}

/** EBENEN-FOKUS-Zeilen (Spec 2026-10-11 §4.3): explizite Ansage gegen den
 *  Lehrbuch-Bias — Fenster-Verknappung allein reicht nicht, das LLM greift
 *  sonst zur erstbesten Hantelübung. */
export function buildPlaneFocusLines(
  reqs: Array<{ pattern: string; planeFocus?: 'frontal' | 'transverse'; planeSlugs?: string[] }>,
): string[] {
  return reqs
    .filter((r) => r.planeFocus && (r.planeSlugs ?? []).length > 0)
    .map((r) => `EBENEN-FOKUS: Wähle für ${r.pattern} heute eine dieser Übungen als Sekundärmuster-Übung — ${r.planeFocus === 'frontal' ? 'laterale' : 'rotierende'} Kraft gehört zum Sport des Athleten: ${r.planeSlugs!.join(', ')}`)
}

/** v2 per-session payload — crosses the Temporal workflow/activity boundary,
 *  so it must stay plain JSON (no Maps, no class instances). */
export type V2SessionContext = {
  workout: FinalWorkout
  day: PlacedDay
  /** block_type -> pool slugs */
  pools: Record<string, string[]>
  sprintPool: string[]
  /** Pool for the deterministic conditioning finisher (appended in code, not by the LLM). */
  conditioningFinisherPool: string[]
  /** Finisher-Format nach Sportgewichtung (Spec 2026-10-10 §3.4) — default intensive. */
  conditioningFinisherFormat?: 'intensive' | 'rounds'
  /** Rotations-Offset (= planCount) gegen die alphabetische Übungs-Monotonie. */
  conditioningFinisherOffset?: number
  /** Pattern-Anforderungen der Kraftblöcke (Spec 2026-10-10 §1.2) — slugs als
   *  string[] wegen der Temporal-Payload-Serialisierung. planeFocus/planeSlugs
   *  (Spec 2026-10-11 §4.3): Ebenen-Betonung des Musters für die Prompt-Ansage. */
  patternReqs?: Array<{ block_type: string; pattern: string; emphasis: 'heavy' | 'normal'; slugs: string[];
    planeFocus?: 'frontal' | 'transverse'; planeSlugs?: string[];
    /** Voller Muster-Pool des Tages — Nachrück-Quelle für die Variation. */
    fullSlugs?: string[] }>
  /** Sport-Präferenzen (QA 10.10.): Übungen aus exercise_sport_groups für die
   *  Gruppe des Users — werden im Prompt explizit als bevorzugt genannt. */
  preferredSlugs?: string[]
  /** CNS-Mikro-Dosis-Kandidaten im Warmup-Pool dieses Tages (Dosierungs-
   *  Härtung 11.10.) — leer/fehlend = kein Validator-Check. */
  warmupCnsPool?: string[]
  /** Alle Aktivierungs-Übungen im Warmup-Pool des Tages, auch wenn heute nur
   *  ein Teil gefordert ist (COD-Fokus) — zum Ersetzen statt Anhängen. */
  warmupCnsAll?: string[]
  /** Mess-Typ je wählbarem Slug (QA 11.10.): reps|duration|distance|
   *  reps_or_duration — treibt Prompt-Marker und Validator-Check. */
  measurementBySlug?: Record<string, string>
  /** Verletzungs-Constraints (Task 6, T5↔T6-Ruling): Slugs mit Modus "block",
   *  deterministisch aus exerciseRows ∩ blockedIds in prepare-v2 abgeleitet —
   *  letzte Instanz gegen einen Enum-Bruch im LLM (stripForbiddenExercises). */
  forbiddenSlugs?: string[]
  /** Verletzungs-Constraints (Finding 3, Review 01.11.): Slugs mit Modus
   *  "light_only", analog forbiddenSlugs aus exerciseRows ∩ lightOnlyIds in
   *  prepare-v2 abgeleitet — treibt capLightOnlyIntensity (deterministische
   *  Intensitäts-Kappung, Spec §3). */
  lightOnlySlugs?: string[]
  /** Regel-Dosierung (Spec 2026-12-01): Regeln, Ziel und Abschlüsse je Übung.
   *  Fehlt nur bei Alt-Payloads laufender Workflows — dann bleibt die
   *  LLM-Dosierung stehen. */
  dosing?: DosingContext
  /** Übungen der Session ohne beladbares Equipment — immer bodyweight. */
  bodyweightOnlySlugs?: string[]
  /** Mobility-Art je Slug in Warm-up- und Cooldown-Pool (02.12.) — treibt
   *  Reihenfolge und Haltezeit im Rahmen. Fehlt bei Alt-Payloads. */
  mobilityMeta?: MobilityMeta
  /** Slot und Richtung je Slug im Plyo-Pool (02.12.) — für die Variation
   *  innerhalb der Woche. Fehlt bei Alt-Payloads. */
  plyoMeta?: PlyoMeta
  /** Volle Tages-Pools der Fenster-Blöcke (accessory, optional, plyo) —
   *  Nachrück-Quelle für die Variation innerhalb der Woche. */
  fullPools?: Record<string, string[]>
  /** Leichte Ergänzung im Kraftblock (03.12.): Familien, reservierte Übungen,
   *  überwindende Isometrien. Fehlt bei Alt-Payloads — dann bleibt die LLM-Auswahl stehen. */
  strengthAdditions?: StrengthAdditionMeta
  /** Lasten aus dem Code (03.12.): letztes Gewicht, Assessment-1RM, Körper-
   *  gewicht. Fehlt bei Alt-Payloads — dann bleibt die LLM-Last stehen. */
  loads?: LoadContext
}

/** Dosierungs-Modus der Session: Spielwoche (maintenance) und Kompakt-Session
 *  stehen beide für „Volumen runter, Intensität bleibt" — dieselbe Gleich-
 *  setzung wie in estimateMinutes, das beide mit 0.7 rechnet. */
export function dosingModeFor(day: Pick<PlacedDay, 'dose' | 'minutes'>): DosingMode {
  return day.dose === 'maintenance' || day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES ? 'reduced' : 'normal'
}

/**
 * Überträgt die Emphasis der Komposition (heavy/normal/light) auf die vom LLM
 * gelieferten Blöcke — das LLM-Schema kennt keine Emphasis, die App braucht sie
 * aber persistiert (z. B. "harter Beintag"-Warnung beim Sprint-Verschieben).
 * Doppelte block_types werden in Auftretensreihenfolge zugeordnet; Blöcke ohne
 * geplantes Gegenstück (sprint, conditioning-Finisher) bleiben unberührt.
 */
export function attachBlockEmphasis(
  blocks: Array<{ block_type: string; emphasis?: string }>,
  planned: Array<{ block_type: string; emphasis?: string }>,
): void {
  const queues = new Map<string, (string | undefined)[]>()
  for (const p of planned) {
    const q = queues.get(p.block_type) ?? []
    q.push(p.emphasis)
    queues.set(p.block_type, q)
  }
  for (const b of blocks) {
    const q = queues.get(b.block_type)
    if (!q || q.length === 0) continue
    const emphasis = q.shift()
    if (emphasis) b.emphasis = emphasis
  }
}

/** Warmup/Cooldown ohne Satzpausen (QA 14.10.): Mobility-Drills ohne Last
 * brauchen keine Pause — das LLM vergab trotzdem 15s, darum deterministisch
 * genullt statt per Prompt erbeten. Distanz-Übungen (Lauf-ABC, Steigerungs-
 * läufe) behalten ihre Pause: der Rückweg IST die Pause. */
export function zeroWarmupCooldownRest(
  blocks: Array<{ block_type: string; exercises: Array<{ target_rest_seconds: number; target_distance_meters?: number | null }> }>,
): void {
  for (const b of blocks) {
    if (b.block_type !== 'warmup' && b.block_type !== 'cooldown') continue
    for (const e of b.exercises ?? []) {
      if ((e.target_distance_meters ?? 0) > 0) continue
      e.target_rest_seconds = 0
    }
  }
}

/** Aktivierung im Warm-up (02.12.): das LLM lässt die CNS-Mikro-Dosis oft
 *  weg — früher kostete das einen zweiten Versuch, jetzt setzt der Code sie
 *  ans Ende des Warm-ups. Steht schon eine ANDERE Aktivierung drin (z. B.
 *  High Knees, wenn heute ein COD-Drill Pflicht ist), wird die ersetzt — zwei
 *  Aktivierungen wären eine zu viel. Die Dosierung kommt danach aus den
 *  Regeln. Gibt den eingesetzten Slug zurück, sonst null. */
export function ensureWarmupCns(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string; order_index?: number }> }>,
  cnsSlugs: string[], offset: number,
  /** Alle Aktivierungs-Übungen des Tages, auch die heute nicht geforderten. */
  allCnsSlugs: string[] = [],
): string | null {
  if (cnsSlugs.length === 0) return null
  const warmup = blocks.find((b) => b.block_type === 'warmup')
  if (!warmup || warmup.exercises.length === 0) return null
  if (warmup.exercises.some((e) => cnsSlugs.includes(e.exercise_slug))) return null
  const sorted = [...cnsSlugs].sort()
  const slug = sorted[((offset % sorted.length) + sorted.length) % sorted.length]
  const other = warmup.exercises.find((e) => allCnsSlugs.includes(e.exercise_slug))
  if (other) {
    other.exercise_slug = slug
    return slug
  }
  const template = warmup.exercises[warmup.exercises.length - 1]
  warmup.exercises.push({
    ...template, exercise_slug: slug, order_index: warmup.exercises.length,
    ...({ target_load_type: 'bodyweight', target_load_value: -1, notes: '' } as object),
  })
  return slug
}

/** Eine Aktivierung, und die zuletzt (03.12.): das LLM wählte High Knees UND
 *  Butt Kicks bzw. stellte Neck Circles hinter die High Knees. Behalten wird
 *  die heute geforderte, sonst die erste; gestrichen wird nur, solange das
 *  Warm-up den Mindestumfang hält. Gibt die gestrichenen Slugs zurück. */
export function finishWarmupActivation(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string; order_index?: number }> }>,
  allCnsSlugs: string[], requiredSlugs: string[], minExercises: number,
): string[] {
  const warmup = blocks.find((b) => b.block_type === 'warmup')
  if (!warmup) return []
  const activations = warmup.exercises.filter((e) => allCnsSlugs.includes(e.exercise_slug))
  if (activations.length === 0) return []
  const keep = activations.find((e) => requiredSlugs.includes(e.exercise_slug)) ?? activations[0]
  const removed: string[] = []
  for (const e of activations) {
    if (e === keep || warmup.exercises.length <= minExercises) continue
    warmup.exercises.splice(warmup.exercises.indexOf(e), 1)
    removed.push(e.exercise_slug)
  }
  if (removed.length === activations.length - 1) {
    warmup.exercises.splice(warmup.exercises.indexOf(keep), 1)
    warmup.exercises.push(keep)
  }
  warmup.exercises.forEach((e, i) => { e.order_index = i })
  return removed
}

/** Last-Härtung (QA 18.10.): der Retry-Fallback übernimmt nach MAX_ATTEMPTS
 * die letzte Session trotz offener Validator-Violations — "0 kg" und
 * "pace 0" (an A-Skips und sogar box_breathing) erreichten so die App.
 * Deterministische Reparatur statt Prompt-Hoffnung:
 *   kg/percent_1rm <= 0 -> Kraftblöcke RPE 7, Warmup/Cooldown bodyweight,
 *   Rest RPE 6; pace <= 0 -> bodyweight (Null-Pace ist überall sinnlos);
 *   rpe <= 0 -> Block-Default (7 Kraft, 6 sonst). */
export function fixInvalidLoads(
  blocks: Array<{ block_type: string; exercises: Array<{ target_load_type: string; target_load_value: number }> }>,
): void {
  for (const b of blocks) {
    const defaultRpe = STRENGTH_BLOCK_TYPES.has(b.block_type) ? 7 : 6
    for (const e of b.exercises ?? []) {
      if (e.target_load_value > 0) continue
      switch (e.target_load_type) {
        case 'pace':
          e.target_load_type = 'bodyweight'
          e.target_load_value = -1
          break
        case 'kg':
        case 'percent_1rm':
          if (b.block_type === 'warmup' || b.block_type === 'cooldown') {
            e.target_load_type = 'bodyweight'
            e.target_load_value = -1
          } else {
            e.target_load_type = 'rpe'
            e.target_load_value = defaultRpe
          }
          break
        case 'rpe':
          e.target_load_value = defaultRpe
          break
      }
    }
  }
}

/** Körpergewichtsübungen (Befund 01.12.): das LLM gab ab_wheel_rollout in
 *  23 von 136 Fällen RPE — die App fragt bei RPE nach kg, an einem Ab Wheel
 *  gibt es aber nichts zu beladen. Was sich laut Katalog nicht beladen lässt
 *  (isLoadable), ist bodyweight, egal was das LLM wählt. Läuft VOR
 *  flagAmrapExercises, das auf bodyweight schaut. */
export function enforceBodyweightLoads(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string; target_load_type: string; target_load_value: number }> }>,
  bodyweightOnlySlugs: Set<string>,
): void {
  if (bodyweightOnlySlugs.size === 0) return
  for (const b of blocks) {
    for (const e of b.exercises ?? []) {
      if (!bodyweightOnlySlugs.has(e.exercise_slug)) continue
      e.target_load_type = 'bodyweight'
      e.target_load_value = -1
    }
  }
}

/** AMRAP (QA 20.10.): Bodyweight-Reps-Arbeit in Kraft- und Core-Blöcken hat
 *  keinen Intensitätsregler — jede feste Range (ab_wheel_rollout „6–8") ist
 *  willkürlich, also gehen alle Sätze bis kurz vors Versagen und die App
 *  zeigt „Max". Die Regel existierte im alten Phase-C-Pfad (generate-plan.ts,
 *  nur primary/secondary) und ging beim v2-Umbau verloren. Läuft NACH
 *  fixInvalidLoads (setzt bodyweight) und enforceMeasurementTypes (nullt
 *  Reps bei Duration-Typen). */
export function flagAmrapExercises(
  blocks: Array<{ block_type: string; exercises: Array<{ target_load_type: string; target_reps_min: number; target_reps_max: number }> }>,
): void {
  for (const b of blocks) {
    if (!AMRAP_BLOCK_TYPES.has(b.block_type)) continue
    for (const e of b.exercises ?? []) {
      if (e.target_load_type !== 'bodyweight') continue
      if (!(e.target_reps_min > 0 || e.target_reps_max > 0)) continue
      ;(e as any).is_amrap = true
    }
  }
}

/** Swap-Grundlage (Spec 2026-10-19): schreibt pro Kraft-Übung das erfüllte
 *  Pattern + dessen Emphasis aus den patternReqs an die Übung — save-plan
 *  persistiert beides, der Swap-Endpoint filtert damit ohne zu raten.
 *  Übungen ohne Req-Treffer (z. B. Datenloch) bleiben unannotiert → null.
 *  Zwei-Pass-Zuordnung (Review 20.10.): ungetaggte Übungen stehen via
 *  Coarse-Fallback in den Fenstern BEIDER Geschwister-Patterns (push_vertical
 *  UND push_horizontal) — first-match vergab dann z. T. das falsche Label und
 *  der Swap bot Vertikal-Alternativen für einen Horizontal-Slot an. Jetzt:
 *  erst eindeutige Übungen, dann Mehrdeutige bevorzugt auf noch unbedeckte
 *  Patterns. */
export function attachPatternAssignment(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string }> }>,
  patternReqs: PatternRequirement[],
): void {
  for (const b of blocks) {
    const reqs = patternReqs.filter((r) => r.block_type === b.block_type)
    if (reqs.length === 0) continue
    const covered = new Set<string>()
    const assign = (e: { exercise_slug: string }, req: PatternRequirement) => {
      ;(e as any).assigned_pattern = req.pattern
      ;(e as any).pattern_emphasis = req.emphasis
      covered.add(req.pattern)
    }
    const ambiguous: Array<{ e: { exercise_slug: string }; matches: PatternRequirement[] }> = []
    for (const e of b.exercises ?? []) {
      const matches = reqs.filter((r) => r.slugs.has(e.exercise_slug))
      if (matches.length === 1) assign(e, matches[0])
      else if (matches.length > 1) ambiguous.push({ e, matches })
    }
    for (const { e, matches } of ambiguous) {
      assign(e, matches.find((r) => !covered.has(r.pattern)) ?? matches[0])
    }
  }
}

/** Mess-Typ erzwingen statt nur prüfen (QA 19.10.): Der Validator verlangt
 *  bei Dauer-Übungen nur target_duration_seconds > 0 — das LLM setzte teils
 *  ZUSÄTZLICH Reps (high_knees "2×15–20"), und Anzeige/Print bevorzugen Reps.
 *  Deterministisch: Dauer-Übungen verlieren ihre Reps (fehlende Dauer → 15s
 *  Drill-Default, Parität zur Migration 20261014100000); Distanz-Übungen mit
 *  gesetzter Distanz ebenso. */
export function enforceMeasurementTypes(
  blocks: Array<{ exercises: Array<{ exercise_slug: string; target_reps_min: number; target_reps_max: number; target_duration_seconds: number; target_distance_meters?: number | null }> }>,
  measurementBySlug: Record<string, string> | undefined,
): void {
  if (!measurementBySlug) return
  for (const b of blocks) {
    for (const e of b.exercises ?? []) {
      const m = measurementBySlug[e.exercise_slug]
      if (m === 'duration') {
        if (!(e.target_duration_seconds > 0)) e.target_duration_seconds = 15
        e.target_reps_min = 0
        e.target_reps_max = 0
      } else if (m === 'distance' && (e.target_distance_meters ?? 0) > 0) {
        e.target_reps_min = 0
        e.target_reps_max = 0
      }
    }
  }
}

/** Strip-Pass gegen Enum-Bruch (Task 6, Review Focus 4): zodResponseFormat
 *  erzwingt die Pool-Slugs als Enum, aber ein Trunkierungs-/Korrektur-Pfad im
 *  Provider kann trotzdem einen verbotenen Slug liefern — und der Validator-
 *  Retry (MAX_ATTEMPTS = 3) nimmt am Ende die letzte Session auch mit offenen
 *  Violations. Letzte, deterministische Instanz VOR der Finisher-Insertion:
 *  entfernt jede Übung mit verbotenem Slug; wird ein Block dadurch leer,
 *  verschwindet der ganze Block (Blöcke verschwinden sonst nie durch
 *  Constraints — nur hier, weil der Block de facto schon leer "ist").
 *  Mutiert `blocks` in place (gleiche Konvention wie attachBlockEmphasis &
 *  Co.) und mutiert NICHTS, wenn forbiddenSlugs leer ist oder nichts trifft —
 *  kein Review-Grund, downstream-Referenzen zu invalidieren. */
export function stripForbiddenExercises(
  blocks: Array<{ block_type: string; exercises: Array<{ exercise_slug: string }> }>,
  forbiddenSlugs: Set<string>,
): string[] {
  const removed: string[] = []
  if (forbiddenSlugs.size === 0) return removed
  for (const b of blocks) {
    for (const e of b.exercises) {
      if (forbiddenSlugs.has(e.exercise_slug)) removed.push(e.exercise_slug)
    }
  }
  if (removed.length === 0) return removed

  for (let i = blocks.length - 1; i >= 0; i--) {
    const b = blocks[i]
    const filtered = b.exercises.filter((e) => !forbiddenSlugs.has(e.exercise_slug))
    if (filtered.length !== b.exercises.length) {
      b.exercises.splice(0, b.exercises.length, ...filtered)
    }
    if (b.exercises.length === 0) blocks.splice(i, 1)
  }
  return removed
}

/** Lowest existing RPE band in diesem Modul (fixInvalidLoads' Non-Strength-
 *  Default — kein eigenständiges "Band"-System in v2, siehe Review 01.11.):
 *  der Cap-Wert für light_only-Übungen (Spec §3). */
export const LIGHT_ONLY_RPE_CAP = 6

/** Intensitäts-Kappung für light_only-Übungen (Finding 3, Review 01.11.,
 *  Spec §3: "bekommt eine Intensitäts-Kappung (Builder: konkrete Mechanik
 *  analog Band-Intensitäten/Pool-relative Intensität)"). light_only bleibt
 *  im Pool wählbar (siehe pool.ts/patternSlugWindow + buildSwapPool) und wird
 *  aus heavy-Emphasis-Slots ausgeschlossen (Task 5 + Finding 2) — aber ohne
 *  diesen Pass konnte eine light_only-Übung in einem NORMAL-Slot trotzdem
 *  mit hohem RPE oder AMRAP herauskommen, was der Spec-Intention (spürbar
 *  reduzierte Belastung) widerspricht.
 *
 *  Konservative, deterministische Mechanik (v2 hat kein eigenes "Band"-/
 *  Pool-relative-Intensitäts-System wie generate-plan.ts v1 — siehe Review):
 *  - AMRAP wird immer gelöscht (offenes "bis Versagen" ist nie "leicht").
 *  - rpe/kg/percent_1rm — alles, was eine tunbare Last/Anstrengung ausdrückt —
 *    wird auf rpe @ LIGHT_ONLY_RPE_CAP vereinheitlicht (niedrigstes im Modul
 *    bereits existierendes RPE-Band, siehe fixInvalidLoads). rpe-Werte
 *    UNTERHALB des Caps bleiben unverändert (kein Hochskalieren).
 *  - bodyweight/pace bleiben unangetastet: keine Lastzahl zum Kappen, und
 *    "leicht" lässt sich ohne Pool-relative Baseline nicht sinnvoll in Pace
 *    übersetzen (dokumentierte Lücke, siehe Fix-Report).
 *  Läuft NACH flagAmrapExercises (braucht das gesetzte is_amrap) und VOR
 *  stripForbiddenExercises (Reihenfolge beliebig, keine Überlappung).
 *  Mutiert `blocks` in place (Konvention wie stripForbiddenExercises & Co.)
 *  und mutiert NICHTS, wenn lightOnlySlugs leer ist (Referenz-No-Op). */
export function capLightOnlyIntensity(
  blocks: Array<{ block_type: string; exercises: Array<{
    exercise_slug: string
    target_load_type: string
    target_load_value: number
    is_amrap?: boolean
  }> }>,
  lightOnlySlugs: Set<string>,
): string[] {
  const capped: string[] = []
  if (lightOnlySlugs.size === 0) return capped
  for (const b of blocks) {
    for (const e of b.exercises ?? []) {
      if (!lightOnlySlugs.has(e.exercise_slug)) continue
      capped.push(e.exercise_slug)
      if (e.is_amrap) e.is_amrap = false
      if (e.target_load_type === 'kg' || e.target_load_type === 'percent_1rm') {
        e.target_load_type = 'rpe'
        e.target_load_value = LIGHT_ONLY_RPE_CAP
      } else if (e.target_load_type === 'rpe') {
        e.target_load_value = Math.min(e.target_load_value, LIGHT_ONLY_RPE_CAP)
      }
      // bodyweight/pace: keine Lastzahl zum Kappen — bleibt unangetastet.
    }
  }
  return capped
}

/** Token-Budget je Versuch (15.12.): Mit 8000 Tokens und reasoning medium
 *  schnitt das Modell bei vollen 90-Min-Sessions ab (finish_reason length).
 *  Dreimal abgeschnitten = „no usable completion", der Plan scheiterte — so
 *  am 15.12. bei einem frisch zahlenden Nutzer. Nach einem Abbruch denkt der
 *  nächste Versuch weniger, statt dasselbe Budget erneut zu verbrauchen. */
export function completionSettings(previousTruncated: boolean): {
  reasoning_effort: 'low' | 'medium'
  max_completion_tokens: number
} {
  return { reasoning_effort: previousTruncated ? 'low' : 'medium', max_completion_tokens: 16000 }
}

export async function runSessionV2(
  input: V2SessionContext & {
    userContext: string
    weekSummary: string
    previousSummaries: string[]
    /** Slugs aus den Kraft-, Accessory-, Optional-, Core- und Plyo-Blöcken
     *  der Vorgänger-Sessions (usedSlugsFromSummaries). */
    usedThisWeek?: string[]
    orderIndex: number
  },
  openai: OpenAI,
): Promise<PlannedSessionLike> {
  const { workout, day, sprintPool, userContext, weekSummary, previousSummaries, orderIndex } = input
  // Variation innerhalb der Woche (02.12.): verbrauchte Übungen fallen aus den
  // Pools — Prompt UND Validator sehen dieselbe verengte Auswahl.
  const varied = applyWeekVariation({
    pools: input.pools, patternReqs: input.patternReqs ?? [],
    usedSlugs: input.usedThisWeek ?? [], plyoMeta: input.plyoMeta, fullPools: input.fullPools,
  })
  for (const note of varied.notes) console.log(`runSessionV2 day ${day.day_of_week}: ${note}`)
  // Alt-Payloads ohne das Feld: Ergänzung bleibt erlaubt, wie sie das LLM wählt.
  const strengthAdditions = input.strengthAdditions ?? { reservedHeavySlugs: [], familyBySlug: {}, overcomingHalf: {}, allowLight: true }
  // Überwindende Isometrie: höchstens einmal je Körperhälfte pro Woche.
  const pools = withoutUsedOvercoming(varied.pools, strengthAdditions.overcomingHalf, input.usedThisWeek ?? [])
  const patternReqs: PatternRequirement[] = varied.patternReqs.map((r) => ({ ...r, slugs: new Set(r.slugs) }))

  const expectedBlocks = workout.blocks.map((b) => b.block_type as string)
  if (day.carries_sprint_block && sprintPool.length > 0) {
    expectedBlocks.splice(expectedBlocks.indexOf('warmup') + 1, 0, 'sprint')
  }

  const poolMap = new Map<string, { slugs: Set<string> }>()
  const poolLines: string[] = []
  for (const bt of expectedBlocks) {
    const pool = bt === 'sprint' ? sprintPool : (pools[bt] ?? [])
    poolMap.set(bt, { slugs: new Set(pool) })
    // Kraftblöcke (Spec 2026-10-10): Pool nach Pattern gruppiert, damit das LLM
    // sieht, welche Übungen welche Anforderung erfüllen.
    const reqsForBlock = patternReqs.filter((r) => r.block_type === bt)
    const mm = input.measurementBySlug ?? {}
    if (reqsForBlock.length > 0) {
      const groups = reqsForBlock.map((r) => `${r.pattern}: [${withMeasurementMarkers([...r.slugs], mm)}]`)
      const isometric = strengthAdditions.allowLight && reqsForBlock.some((r) => r.emphasis === 'heavy')
        ? overcomingPoolLine(pool, strengthAdditions.overcomingHalf, mm) : null
      if (isometric) groups.push(isometric)
      poolLines.push(`- \`${bt}\`: ${groups.join(' | ')}`)
    } else {
      poolLines.push(`- \`${bt}\`: ${withMeasurementMarkers(pool, mm) || '(leer)'}`)
    }
  }
  const allSlugs = [...new Set(expectedBlocks.flatMap((bt) => [...poolMap.get(bt)!.slugs]))]
  const schema = buildV2SessionSchema(expectedBlocks, allSlugs)

  // Sport-Präferenz-Zeile (QA 10.10.): nur Übungen, die in dieser Session auch
  // wählbar sind — gegen den Lehrbuch-Bias braucht das LLM die explizite Ansage.
  const allSlugSet = new Set(allSlugs)
  const preferredInSession = (input.preferredSlugs ?? []).filter((s) => allSlugSet.has(s))
  const basePrompt = V2_SESSION_PROMPT({
    workout, day, poolLines,
    sprintPoolLine: day.carries_sprint_block ? sprintPool.join(', ') : null,
    preferredLine: preferredInSession.length > 0 ? preferredInSession.join(', ') : null,
    planeFocusLines: buildPlaneFocusLines(varied.patternReqs),
    userContext, weekSummary, previousSummaries,
  })

  let feedback: string | undefined
  let lastSession: z.infer<typeof schema> | undefined
  let truncated = false
  const MAX_ATTEMPTS = 3

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prompt = feedback
      ? `${basePrompt}\n\n## KORREKTUR (vorheriger Versuch ungültig)\n${feedback}\nBehebe alle genannten Verstöße und gib die vollständige Session zurück.`
      : basePrompt
    const completion = await openai.chat.completions.create({
      // QA 11.10.: mini auf low ignorierte weiche Prompt-Regeln (Einheiten,
      // Block-Größen) — medium ist der größte Adhärenz-Sprung pro Euro; die
      // harten Regeln sichert weiterhin der Validator.
      model: 'gpt-5.4-mini',
      messages: [{ role: 'user', content: prompt }],
      ...completionSettings(truncated),
      response_format: zodResponseFormat(schema, 'data'),
    })
    const choice = completion.choices[0]
    if (choice.finish_reason === 'length' || !choice.message.content) {
      truncated = true
      console.warn(`runSessionV2 day ${day.day_of_week} attempt ${attempt}: keine verwertbare Antwort (finish_reason ${choice.finish_reason}, ${completion.usage?.completion_tokens ?? '?'} Tokens)`)
      feedback = 'Antwort abgeschnitten — kompakter antworten.'
      continue
    }
    lastSession = JSON.parse(choice.message.content)
    const compact = day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES
    // Die CNS-Mikro-Dosis prüft der Validator nicht mehr (02.12.): fehlt sie,
    // setzt ensureWarmupCns sie unten ein — kein zweiter Versuch dafür.
    const violations = findV2Violations(lastSession as any, poolMap, expectedBlocks, patternReqs, {
      // Einheiten nur dort prüfen, wo die LLM-Dosierung stehen bleibt.
      ruleDosedBlocks: input.dosing ? RULE_DOSED_BLOCK_TYPES : undefined,
      measurementBySlug: input.measurementBySlug,
      minWarmup: compact ? 2 : 3, minCooldown: 2,
    })
    if (violations.length === 0) break
    feedback = violations.map((v) => `- ${v}`).join('\n')
    console.warn(`runSessionV2 day ${day.day_of_week} attempt ${attempt}: ${violations.length} violations\n${feedback}`)
  }
  if (!lastSession) throw new Error(`runSessionV2: no usable completion for day ${day.day_of_week}`)

  // Deterministic conditioning finisher (integrated carrier): appended in code
  // before the cooldown — its minutes were already budgeted by the layout engine.
  const blocks = [...(lastSession as any).blocks]
  attachBlockEmphasis(blocks, workout.blocks as any)
  // Mobility im Rahmen (02.12.): VOR Mess-Typ und Dosierung, weil hier
  // Übungen ersetzt werden können — die neue bekommt danach ihre Regel.
  const mobilityMeta = input.mobilityMeta ?? {}
  enforceCooldownOrder(blocks, mobilityMeta, pools['cooldown'] ?? [])
  placeWarmupStatics(blocks, mobilityMeta, pools['warmup'] ?? [])
  const cnsAdded = ensureWarmupCns(blocks, day.suppress_micro_dose ? [] : (input.warmupCnsPool ?? []),
    (input.conditioningFinisherOffset ?? 0) + orderIndex, input.warmupCnsAll ?? [])
  if (cnsAdded) console.log(`runSessionV2 day ${day.day_of_week}: Aktivierung fehlte im Warm-up — ${cnsAdded} eingesetzt`)
  const allCns = input.warmupCnsAll ?? []
  const cnsRemoved = finishWarmupActivation(blocks, allCns, input.warmupCnsPool ?? [],
    day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES ? 2 : 3)
  if (cnsRemoved.length > 0) console.log(`runSessionV2 day ${day.day_of_week}: zweite Aktivierung im Warm-up gestrichen — ${cnsRemoved.join(', ')}`)
  for (const note of dedupeWithinBlocks(blocks, pools, patternReqs)) console.log(`runSessionV2 day ${day.day_of_week}: ${note}`)
  for (const note of settleStrengthAdditions(blocks, pools, patternReqs, strengthAdditions)) console.log(`runSessionV2 day ${day.day_of_week}: ${note}`)
  zeroWarmupCooldownRest(blocks)
  fixInvalidLoads(blocks)
  attachPatternAssignment(blocks, patternReqs)
  enforceMeasurementTypes(blocks, input.measurementBySlug)
  // Regel-Dosierung (Spec 2026-12-01): Sätze, Wdh./Sekunden und Pausen kommen
  // aus dosing_rules, nicht vom LLM. NACH attachPatternAssignment (die Rolle
  // im Kraftblock ist pattern_emphasis) und enforceMeasurementTypes; VOR
  // flagAmrapExercises, das auf die gesetzten Wdh. schaut.
  enforceBodyweightLoads(blocks, new Set(input.bodyweightOnlySlugs ?? []))
  if (input.dosing) applyDosingRules(blocks, input.dosing, dosingModeFor(day))
  else console.warn(`runSessionV2 day ${day.day_of_week}: kein Dosierungs-Kontext — LLM-Dosierung bleibt stehen`)
  // Lasten (03.12.): NACH der Dosierung — die Umrechnung braucht die Wdh.
  if (input.loads) applyLoads(blocks, input.loads)
  capWarmupHolds(blocks, mobilityMeta)
  flagAmrapExercises(blocks)
  // Verletzungs-Constraint (Finding 3): light_only-Kappung NACH flagAmrap-
  // Exercises (braucht das gesetzte is_amrap), vor dem Forbidden-Strip.
  capLightOnlyIntensity(blocks, new Set(input.lightOnlySlugs ?? []))
  // Verletzungs-Constraints (Task 6): letzte deterministische Instanz, VOR
  // der Finisher-Insertion — ein per Enum-Bruch durchgerutschter verbotener
  // Slug darf die Session nie erreichen (Review Focus 4).
  const strippedSlugs = stripForbiddenExercises(blocks, new Set(input.forbiddenSlugs ?? []))
  let injuryNote: string | null = null
  if (strippedSlugs.length > 0) {
    console.warn(`runSessionV2 day ${day.day_of_week}: stripped forbidden slug(s) despite enum constraint + retries: ${strippedSlugs.join(', ')}`)
    injuryNote = `Hinweis: ${strippedSlugs.join(', ')} wegen deiner Verletzungs-Angabe aus dieser Session entfernt.`
  }
  let hasFinisher = false
  if (day.carries_conditioning_finisher) {
    const cooldownIdx = blocks.findIndex((b: any) => b.block_type === 'cooldown')
    const insertAt = cooldownIdx === -1 ? blocks.length : cooldownIdx
    const finisher = buildConditioningFinisherBlock(
      input.conditioningFinisherPool, insertAt,
      input.conditioningFinisherFormat ?? 'intensive', input.conditioningFinisherOffset ?? 0)
    if (finisher) {
      hasFinisher = true
      blocks.splice(insertAt, 0, finisher)
      blocks.forEach((b: any, i: number) => { b.order_index = i })
    } else {
      console.warn(`runSessionV2 day ${day.day_of_week}: conditioning finisher pool too small — skipped`)
    }
  }

  return {
    ...(lastSession as any),
    // Name deterministisch überschreiben (QA 09.10.): der LLM-Name schleuste
    // Sportart und Tag-Nummer ein. Fokus-Titel (10.10.) aus den GEPLANTEN
    // Blöcken — nur die tragen patterns/variant, die Output-Blöcke nicht.
    name: trainingSessionTitle(workout.blocks as any, day),
    // Unterzeile (12.12.) ebenfalls deterministisch statt LLM-Jargon; der
    // Verletzungs-Hinweis in eigener Zeile, damit die App Zeile 1 übersetzen kann.
    description: [trainingSessionDescription(workout.blocks as any, { conditioning: hasFinisher }), injuryNote]
      .filter(Boolean).join('\n'),
    // Deterministisch statt vom LLM gewählt: Spielwoche = reduced.
    mode_slug: day.dose === 'maintenance' ? 'reduced' : 'full',
    blocks,
    day_of_week: day.day_of_week,
    order_index: orderIndex,
    session_type: 'training',
    dropped_blocks: workout.dropped.length > 0 ? workout.dropped : undefined,
  }
}
