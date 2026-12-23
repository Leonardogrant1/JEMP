// Deterministic mobility + conditioning session builders (spec §2.6, §1.4).
// Pure — picks by ascending intensity then slug; formats are the prescription.

import type { PlacedDay } from '../week-layout'
import { effectiveRegion } from '../taxonomy'
import { legacyBlockAllows, rotatedPoolWindow, type V2Exercise } from './pool'
import type { PlannedSessionLike } from './build-speed-session'
import type { ConditioningFormat } from './conditioning-format'

const byIntensityThenSlug = (a: V2Exercise, b: V2Exercise) =>
  (a.intensity_score ?? 5) - (b.intensity_score ?? 5) || a.slug.localeCompare(b.slug)

// Conditioning trainiert Intensität über Zeit bei sicherer Technik — nicht
// maximale Last (QA 10.10.). Maximal-Plyo gehört in den Plyo-Block (wenige
// Qualitäts-Wdh, volle Pause), nie ins Intervall; der Intensitäts-Cap hält
// auch submaximale Grenzfälle (z. B. reaktive Single-Leg-Jumps) draußen.
const CONDITIONING_MAX_INTENSITY = 7
// Minimum 3 (E2E 10.10.): Intensität-2-Übungen wie Leg Swings sind Prep/Mobility
// in Plyo-Verkleidung — als Intervall-/Zirkelstation wirkungslos.
const CONDITIONING_MIN_INTENSITY = 3
const isConditioningExercise = (e: V2Exercise) =>
  (e.category_slug === 'lower_body_plyometrics' || e.category_slug === 'conditioning') &&
  e.sprint_type === null &&
  e.plyo_type !== 'maximal' &&
  (e.intensity_score ?? 5) <= CONDITIONING_MAX_INTENSITY &&
  (e.intensity_score ?? 5) >= CONDITIONING_MIN_INTENSITY &&
  // Intervalle laufen auf Zeit — seit der festen Einheit pro Übung (17.12.)
  // gehören nur Zeit-Übungen hinein.
  e.measurement_type === 'duration'

/** Conditioning formats (spec §2.6): the format is the prescription, exercises fill it. */
export const CONDITIONING_FORMATS = {
  interval_30_30: { work: 30, rest: 30, rounds: 10 },
  circuit_40_20: { work: 40, rest: 20, rounds: 4 },
} as const

function durationExercise(ex: V2Exercise, order: number, seconds: number, rest: number) {
  return {
    exercise_slug: ex.slug, order_index: order, notes: '',
    target_sets: 1, target_reps_min: -1, target_reps_max: -1,
    target_duration_seconds: seconds, target_distance_meters: -1,
    target_rest_seconds: rest, target_load_type: 'bodyweight' as const, target_load_value: -1,
  }
}

/** Rahmen-Übung (Einstieg, Gelenke, Warm-up/Cooldown): die feste Einheit der
 *  Übung entscheidet (17.12.) — Wdh.-Übungen bekommen 8–10 Wdh. wie die
 *  Warm-up-Regel, alle anderen die Sekunden. */
function frameExercise(ex: V2Exercise, order: number, seconds: number, rest: number) {
  const row = durationExercise(ex, order, seconds, rest)
  return ex.measurement_type === 'reps'
    ? { ...row, target_reps_min: 8, target_reps_max: 10, target_duration_seconds: -1 }
    : row
}

/** Bis hierhin gilt eine Mobility-Session als Kurzversion (10–15 min). */
export const MOBILITY_SHORT_MAX_MINUTES = 15

// Umfang je Version (02.12.). Voll, ca. 25–30 min: 3–5 min Einstieg, 15–20 min
// Hauptteil, 5–8 min Dehnen. Kurz, ca. 10–15 min: für volle Tage und als
// zweite Session der Woche.
const MOBILITY_SHAPE = {
  full: { openerSeconds: 90, joints: 3, main: 4, mainSets: 3, mainRest: 45, closers: 3 },
  short: { openerSeconds: 60, joints: 1, main: 2, mainSets: 2, mainRest: 30, closers: 2 },
} as const

// Körperbereiche, grob genug für „Einstieg und Dehnung passen zum Hauptteil".
const MOBILITY_AREA: Record<string, string> = {
  hip: 'hip', groin: 'hip', glute: 'hip', hamstring: 'hip', quad: 'hip',
  ankle: 'ankle', calf: 'ankle',
  thoracic: 'spine', lower_back: 'spine', core: 'spine',
  shoulder: 'shoulder', upper_back: 'shoulder', chest: 'shoulder', tricep: 'shoulder',
  neck: 'neck', forearm: 'wrist',
}
const UPPER_MOBILITY_AREAS = new Set(['spine', 'shoulder', 'neck', 'wrist'])
const LOWER_MOBILITY_AREAS = new Set(['hip', 'ankle'])
const mobilityArea = (e: V2Exercise): string | null => MOBILITY_AREA[effectiveRegion(e) ?? ''] ?? null

/** Loaded Mobility läuft leicht: die Position zählt, nicht die Last. */
const LOADED_MOBILITY_RPE = 4

/** Art der Übung; ohne mobility_type (ältere Caller) aus exercise_type abgeleitet. */
function mobilityKind(e: V2Exercise): 'dynamic' | 'static' | 'loaded' | null {
  if (e.mobility_type === 'dynamic' || e.mobility_type === 'static' || e.mobility_type === 'loaded') return e.mobility_type
  if (e.exercise_type === 'dynamic') return 'dynamic'
  if (e.exercise_type === 'restorative' || e.exercise_type === 'breathing') return 'static'
  return null
}
const isBreathing = (e: V2Exercise) => e.exercise_type === 'breathing'
const isFoamRoll = (e: V2Exercise) => e.slug.endsWith('_foam_roll')

export function buildMobilitySession(input: {
  day: PlacedDay
  exercises: V2Exercise[]
  orderIndex: number
  /** Rotations-Offset (QA 11.10.): sort().slice() wählte für jeden User in
   *  jedem Plan dieselben 5 leichtesten Übungen. */
  planCount?: number
  /** Loaded-Übungen mit Gewichts-Equipment (isWeightLoaded): sie bekommen
   *  eine Last-Vorgabe, damit die App Gewicht + Wdh. abfragt. Band-Übungen
   *  und alles andere bleiben bodyweight. */
  weightedSlugs?: Set<string>
  /** Übungen über ihrem Höchstlevel (als Hauptübung zu leicht): nur für
   *  Einstieg und Dehnungen, nie für den Hauptteil. */
  frameExercises?: V2Exercise[]
  /** Generator v3 (Auffüllen, 18.12.): zusätzliche Übungen im Hauptteil. */
  extraMain?: number
  /** Generator v3 (18.12.): höchstens eine Übung je Familie in der Einheit
   *  (KB- und DB-Loaded-Cossack). Ohne Angabe wie bisher (v2). */
  familyOf?: (e: V2Exercise) => string
}): { session: PlannedSessionLike; notes: string[] } | null {
  const { day, exercises, orderIndex } = input
  const pool = exercises.filter((e) => e.category_slug === 'mobility').sort(byIntensityThenSlug)
  if (pool.length < 3) return null
  const framePool = [...pool, ...(input.frameExercises ?? []).filter((e) => e.category_slug === 'mobility')]
    .sort(byIntensityThenSlug)

  // Aufbau (02.12.): Einstieg (Atmung + Gelenke, dynamisch) → Hauptteil
  // (Loaded Mobility, mehrere Sätze) → statisches Dehnen. Loaded braucht
  // warmes Gewebe und steht darum nie am Anfang; Einstieg und Dehnungen
  // richten sich nach den Bereichen des Hauptteils. Picks rotieren mit
  // planCount. Der Pool ist bereits level-/equipment-gefiltert — wer keine
  // Loaded-Varianten sehen darf, bekommt aktive Übungen ohne Last.
  const baseShape = MOBILITY_SHAPE[day.minutes <= MOBILITY_SHORT_MAX_MINUTES ? 'short' : 'full']
  const shape = { ...baseShape, main: baseShape.main + (input.extraMain ?? 0) }
  const offset = input.planCount ?? 0
  const used = new Set<string>()
  const usedFamilies = new Set<string>()
  const familyOf = input.familyOf
  /** Je Familie nur die erste Kandidatin (Reihenfolge bleibt), ohne schon gewählte Familien. */
  const onePerFamily = (cands: V2Exercise[]): V2Exercise[] => {
    if (!familyOf) return cands
    const seen = new Set(usedFamilies)
    return cands.filter((e) => {
      const f = familyOf(e)
      if (seen.has(f)) return false
      seen.add(f)
      return true
    })
  }
  const take = (cands: V2Exercise[], n: number): V2Exercise[] => {
    if (n <= 0) return []
    const picks = rotatedPoolWindow(onePerFamily(cands.filter((e) => !used.has(e.slug))), offset, n)
    for (const p of picks) {
      used.add(p.slug)
      if (familyOf) usedFamilies.add(familyOf(p))
    }
    return picks
  }
  /** Erst Kandidaten, die die Bedingung erfüllen; der Rest füllt nur auf. */
  const takePreferring = (cands: V2Exercise[], prefer: (e: V2Exercise) => boolean, n: number): V2Exercise[] => {
    const first = take(cands.filter(prefer), n)
    return [...first, ...take(cands.filter((e) => !prefer(e)), n - first.length)]
  }
  const intensity = (e: V2Exercise) => e.intensity_score ?? 5
  const kind = mobilityKind

  const opener = take(framePool.filter(isBreathing), 1)
  // Hauptteil: erst die Hälfte für den Oberkörper und die Hälfte für den
  // Unterkörper sichern, dann auffüllen, falls eine Seite zu wenig hergibt. Ohne das füllten Quad, Hüfte, Adduktoren und Hamstrings als
  // vier „verschiedene" Regionen die ganze Session mit Beinen (02.12.).
  const mainCands = pool.filter((e) => kind(e) === 'loaded' || (kind(e) === 'dynamic' && intensity(e) >= 3))
  const isLoaded = (e: V2Exercise) => kind(e) === 'loaded'
  const isUpper = (e: V2Exercise) => UPPER_MOBILITY_AREAS.has(mobilityArea(e) ?? '')
  const isLower = (e: V2Exercise) => LOWER_MOBILITY_AREAS.has(mobilityArea(e) ?? '')
  const half = Math.floor(shape.main / 2)
  const upperPick = takePreferring(mainCands.filter(isUpper), isLoaded, half)
  const lowerPick = takePreferring(mainCands.filter(isLower), isLoaded, half)
  const main = [
    ...upperPick, ...lowerPick,
    ...takePreferring(mainCands, isLoaded, shape.main - upperPick.length - lowerPick.length),
  ].sort((a, b) => intensity(a) - intensity(b) || a.slug.localeCompare(b.slug))
  const mainAreas = new Set(main.map(mobilityArea).filter((a): a is string => a !== null))
  const fitsMain = (e: V2Exercise) => mainAreas.size === 0 || mainAreas.has(mobilityArea(e) ?? '')
  // Hat der Hauptteil Ober- UND Unterkörper, bekommt jede Seite zuerst eine
  // Übung (03.12.: drei Schulter-/BWS-Übungen im Einstieg vor Cossack Squat
  // und Good Morning) — dann erst auffüllen.
  const mainSides = [isLower, isUpper].filter((side) => main.some(side))
  const takeForMain = (cands: V2Exercise[], n: number): V2Exercise[] => {
    const perSide = mainSides.length > 1 && n >= mainSides.length
      ? mainSides.flatMap((side) => takePreferring(cands.filter(side), fitsMain, 1))
      : []
    return [...perSide, ...takePreferring(cands, fitsMain, n - perSide.length)]
  }
  const joints = takeForMain(framePool.filter((e) => kind(e) === 'dynamic' && intensity(e) <= 2), shape.joints)
  const statics = framePool.filter((e) => kind(e) === 'static' && !isBreathing(e))
  const stretches = takeForMain(statics.filter((e) => !isFoamRoll(e)), shape.closers)
  // Foam Roll nur, wenn Dehnungen fehlen — und dann höchstens eine.
  const closers = stretches.length < shape.closers
    ? [...stretches, ...takePreferring(statics.filter(isFoamRoll), fitsMain, 1)]
    : stretches

  // Hauptteil: Wiederholungen, außer die Übung ist ein reiner Hold.
  const mainExercise = (e: V2Exercise, i: number) =>
    e.measurement_type === 'duration'
      ? { ...durationExercise(e, i, 45, shape.mainRest), target_sets: shape.mainSets }
      : {
        exercise_slug: e.slug, order_index: i, notes: '',
        target_sets: shape.mainSets, target_reps_min: 6, target_reps_max: 8,
        target_duration_seconds: -1, target_distance_meters: -1,
        target_rest_seconds: shape.mainRest,
        // RPE ist die interne Last-Vorgabe; die App fragt dabei kg ab.
        ...(kind(e) === 'loaded' && input.weightedSlugs?.has(e.slug)
          ? { target_load_type: 'rpe' as const, target_load_value: LOADED_MOBILITY_RPE }
          : { target_load_type: 'bodyweight' as const, target_load_value: -1 }),
      }

  const structured = opener.length + joints.length + main.length + closers.length >= 4
    ? [
      ...opener.map((e, i) => frameExercise(e, i, shape.openerSeconds, 15)),
      ...joints.map((e, i) => frameExercise(e, i, 45, 15)),
      ...main.map((e, i) => mainExercise(e, i)),
      ...closers.map((e, i) => frameExercise(e, i, 60, 0)),
    ].map((e, i) => ({ ...e, order_index: i }))
    // Fallback (untypisierter/dünner Pool): bisheriges Verhalten.
    : pool
      .slice(0, Math.min(7, Math.max(5, pool.length >= 5 ? 5 : pool.length)))
      .map((e, i) => frameExercise(e, i, 45, 15))

  return {
    session: {
      name: 'Mobility-Einheit',
      mode_slug: 'recovery',
      estimated_duration_minutes: day.minutes,
      day_of_week: day.day_of_week,
      order_index: orderIndex,
      session_type: 'mobility',
      description: 'Beweglichkeit und Regeneration — ruhiger Reiz am Ruhetag.',
      pause_between_sets: 15,
      flexible_window: day.flexible_window,
      blocks: [{
        block_type: 'mobility', order_index: 0, focused_category_slug: 'mobility',
        exercises: structured,
      }],
    },
    notes: [],
  }
}

/** Maschinen-Übungen (Spec §7.2) — Pool-Präsenz IST der Verfügbarkeitsbeweis,
 *  der Pool ist bereits equipment-/env-gefiltert. */
export const MACHINE_SLUGS = ['treadmill_run', 'stationary_bike_ride', 'rowing_erg', 'air_bike_ride']
/** Lauf-Deckel (Spec §1.1): wer 60 min einstellt, erwartet Krafttraining,
 *  keinen einstündigen Lauf — der Rest des Zeitfensters bleibt unverplant. */
export const EXTENSIVE_RUN_CAP_MINUTES = 35

const EXTENSIVE_DESCRIPTION = 'Lockere Dauerarbeit für die aerobe Basis — du solltest dich nebenbei unterhalten können.'
const EXTENSIVE_CAPPED_DESCRIPTION = 'Lockere Dauerarbeit für die aerobe Basis — bewusst kürzer als dein Zeitfenster: mehr Umfang bringt heute nichts, er würde nur ermüden.'

export type ConditioningSessionInput = {
  day: PlacedDay
  exercises: V2Exercise[]
  orderIndex: number
  format?: ConditioningFormat       // default 'intensive' (Back-Compat für Alt-Aufrufer)
  planCount?: number                // default 0 — deterministische Rotation (Spec §3)
  sportGroup?: string
  runAnchor?: V2Exercise | null     // easy_jog aus dem Outdoor-Pool; null = kein Outdoor
  /** Generator v3: ersetzt die Sortierung byIntensityThenSlug des Conditioning-Pools. */
  order?: (pool: V2Exercise[]) => V2Exercise[]
  /** Generator v3 (23.12.): höchstens eine Station je Familie (die erste in der Reihenfolge). */
  familyOf?: (e: V2Exercise) => string
}

/** Sortierung des Conditioning-Pools: v3-Hook oder Standard. */
const sortConditioning = (input: { order?: (pool: V2Exercise[]) => V2Exercise[] }, pool: V2Exercise[]) =>
  input.order ? input.order(pool) : [...pool].sort(byIntensityThenSlug)

/** Inhalt des Conditioning-Blocks eines Formats + Session-Metadaten. */
type FormatContent = {
  exercises: any[]
  estimatedMinutes: number
  name: string
  description: string
  pause: number
}

/** Extensiv (Spec §1.1): Varianten-Kette Lauf → Maschine → Zirkel; null = unfüllbar. */
function buildExtensiveContent(input: ConditioningSessionInput, pool: V2Exercise[]): FormatContent | null {
  const { day, runAnchor } = input
  const planCount = input.planCount ?? 0
  if (runAnchor) {
    const minutes = Math.min(EXTENSIVE_RUN_CAP_MINUTES, day.minutes - 8)
    const capped = day.minutes - 8 > EXTENSIVE_RUN_CAP_MINUTES
    return {
      exercises: [{ ...durationExercise(runAnchor, 0, minutes * 60, 0), target_rounds: 1 }],
      estimatedMinutes: minutes + 8,
      name: 'Conditioning — Basis',
      description: capped ? EXTENSIVE_CAPPED_DESCRIPTION : EXTENSIVE_DESCRIPTION,
      pause: 0,
    }
  }
  const machines = sortConditioning(input, pool.filter((e) => MACHINE_SLUGS.includes(e.slug)))
  if (machines.length > 0) {
    const m = machines[planCount % machines.length]
    return {
      exercises: [{ ...durationExercise(m, 0, 420, 90), target_rounds: 3 }],
      estimatedMinutes: 34, // 3 × (7 min + 90 s) + 8 min Rahmen
      name: 'Conditioning — Basis',
      description: EXTENSIVE_DESCRIPTION,
      pause: 90,
    }
  }
  const circuit = pool.filter((e) => (e.intensity_score ?? 5) <= 5)
  if (circuit.length >= 3) {
    const offset = planCount % circuit.length
    const picks = [0, 1, 2].map((i) => circuit[(offset + i) % circuit.length])
    return {
      exercises: picks.map((e, i) => ({ ...durationExercise(e, i, 180, 60), target_rounds: 2 })),
      estimatedMinutes: 32, // 2 Runden × 3 Stationen × 4 min + 8 min Rahmen
      name: 'Conditioning — Basis',
      description: EXTENSIVE_DESCRIPTION,
      pause: 60,
    }
  }
  return null
}

/** Rundentauglich = trägt 3 min am Stück (Spec §1.3) — eine echte Runde ist
 *  drei Minuten EINE Tätigkeit, die Dreiteilung ist bewusst letzte Wahl. */
export const ROUNDS_CONTINUOUS_SLUGS = ['heavy_bag_work', 'shadow_boxing', 'jump_rope_standard', 'air_bike_ride', 'rowing_erg', 'stationary_bike_ride']

const ROUNDS_DESCRIPTION = 'Rundenformat wie im Wettkampf — 3 Minuten Arbeit, 1 Minute Pause. Teile dir die Runde ein.'

/** Rounds (Spec §1.3): 3 min Arbeit / 1 min Rundenpause × 3–5; null = unfüllbar. */
function buildRoundsContent(input: ConditioningSessionInput, pool: V2Exercise[]): FormatContent | null {
  const { day, sportGroup } = input
  const planCount = input.planCount ?? 0
  const n = Math.max(3, Math.min(5, Math.floor((day.minutes - 8) / 4)))
  const candidates = sortConditioning(input, pool.filter((e) => ROUNDS_CONTINUOUS_SLUGS.includes(e.slug)))

  if (candidates.length > 0) {
    // Kampfsport: Sack vor Shadow Boxing (analog COMBAT_SPRINT_PREFERENCE), sonst Rotation.
    const primary = (sportGroup === 'combat_sports'
      ? candidates.find((e) => e.slug === 'heavy_bag_work') ?? candidates.find((e) => e.slug === 'shadow_boxing')
      : undefined) ?? candidates[planCount % candidates.length]
    const second = candidates.find((e) => e.slug !== primary.slug)
    const entries = n >= 4 && second
      ? [{ ex: primary, rounds: Math.ceil(n / 2) }, { ex: second, rounds: Math.floor(n / 2) }]
      : [{ ex: primary, rounds: n }]
    return {
      exercises: entries.map((e2, i) => ({ ...durationExercise(e2.ex, i, 180, 60), target_rounds: e2.rounds })),
      estimatedMinutes: n * 4 + 8,
      name: 'Conditioning — Rounds',
      description: ROUNDS_DESCRIPTION,
      pause: 60,
    }
  }
  // Fallback-Dreiteilung: fühlt sich nach Circuit an, nicht nach Runde — letzte Wahl.
  if (pool.length >= 3) {
    const picks = pool.slice(0, 3)
    return {
      exercises: picks.map((e, i) => ({ ...durationExercise(e, i, 60, i === 2 ? 60 : 0), target_rounds: n })),
      estimatedMinutes: n * 4 + 8,
      name: 'Conditioning — Rounds',
      description: ROUNDS_DESCRIPTION,
      pause: 60,
    }
  }
  return null
}

/** Intensiv (Spec §1.2): bisherige Logik unverändert — 30/30 bzw. 40/20 nach Pool-Intensität. */
function buildIntensiveContent(day: PlacedDay, pool: V2Exercise[]): FormatContent | null {
  if (pool.length < 3) return null
  const intense = pool.filter((e) => (e.intensity_score ?? 0) >= 5)
  const format = intense.length >= 4 ? CONDITIONING_FORMATS.circuit_40_20 : CONDITIONING_FORMATS.interval_30_30
  const picked = pool.slice(0, Math.min(5, Math.max(3, pool.length)))
  return {
    exercises: picked.map((e, i) => ({
      ...durationExercise(e, i, format.work, format.rest),
      target_rounds: format.rounds,
    })),
    estimatedMinutes: day.minutes,
    name: 'Conditioning — Intervalle',
    description: 'Intervall-Arbeit für die Ausdauer-Basis — Format vor Übung.',
    pause: format.rest,
  }
}

export function buildConditioningSession(input: ConditioningSessionInput): { session: PlannedSessionLike; notes: string[] } | null {
  const { day, exercises, orderIndex } = input
  const sorted = sortConditioning(input, exercises.filter(isConditioningExercise))
  const seenFamilies = new Set<string>()
  const pool = !input.familyOf ? sorted : sorted.filter((e) => {
    const f = input.familyOf!(e)
    if (seenFamilies.has(f)) return false
    seenFamilies.add(f)
    return true
  })
  const notes: string[] = []

  // Format-Auswahl mit Degradierung (Spec §3.5): unfüllbare Formate fallen auf intensiv.
  let content: FormatContent | null = null
  const requested = input.format ?? 'intensive'
  if (requested === 'extensive') {
    content = buildExtensiveContent(input, pool)
    if (!content) notes.push('Extensiv nicht füllbar — degradiert auf intensiv')
  } else if (requested === 'rounds') {
    content = buildRoundsContent(input, pool)
    if (!content) notes.push('Rounds nicht füllbar — degradiert auf intensiv')
  }
  if (!content) content = buildIntensiveContent(day, pool)
  if (!content) return null

  const mobilityPool = exercises.filter((e) => e.category_slug === 'mobility').sort(byIntensityThenSlug)
  // Legacy-Block-Tag respektieren (QA 09.10.): kein Box Breathing im Warmup
  const warmupPicks = mobilityPool.filter((e) => legacyBlockAllows(e, 'warmup')).slice(0, 2)
  const warmupSlugs = new Set(warmupPicks.map((e) => e.slug))
  const cooldownPicks = mobilityPool.filter((e) => legacyBlockAllows(e, 'cooldown') && !warmupSlugs.has(e.slug)).slice(0, 2)

  return {
    session: {
      name: content.name,
      mode_slug: 'full',
      estimated_duration_minutes: content.estimatedMinutes,
      day_of_week: day.day_of_week,
      order_index: orderIndex,
      session_type: 'conditioning',
      description: content.description,
      pause_between_sets: content.pause,
      blocks: [
        {
          block_type: 'warmup', order_index: 0, focused_category_slug: 'mobility',
          exercises: warmupPicks.map((e, i) => frameExercise(e, i, 45, 15)),
        },
        {
          block_type: 'conditioning', order_index: 1, focused_category_slug: 'lower_body_plyometrics',
          exercises: content.exercises,
        },
        {
          block_type: 'cooldown', order_index: 2, focused_category_slug: 'mobility',
          exercises: cooldownPicks.map((e, i) => frameExercise(e, i, 45, 15)),
        },
      ],
    },
    notes,
  }
}

/** Integrated conditioning finisher (~10 min at the end of a workout) — the
 *  fallback carrier when conditioning level >= 2 has no own day. Compact
 *  interval format; the week-layout engine already budgeted its minutes
 *  (CONDITIONING_FINISHER_MINUTES), so it displaces content, never extends
 *  the session. Returns null below 2 slugs (never an empty/thin block). */
export function buildConditioningFinisherBlock(
  poolSlugs: string[],
  orderIndex: number,
  format: 'intensive' | 'rounds' = 'intensive',
  offset = 0,
): { block_type: string; order_index: number; focused_category_slug: string; exercises: any[] } | null {
  if (poolSlugs.length < 2) return null

  const finisherExercise = (slug: string, i: number, work: number, rest: number, rounds: number) => ({
    exercise_slug: slug, order_index: i, notes: '',
    target_sets: 1, target_reps_min: -1, target_reps_max: -1,
    target_duration_seconds: work, target_distance_meters: -1,
    target_rest_seconds: rest, target_load_type: 'bodyweight' as const,
    target_load_value: -1, target_rounds: rounds,
  })
  const block = (exercises: any[]) => ({
    block_type: 'conditioning', order_index: orderIndex,
    focused_category_slug: 'lower_body_plyometrics', exercises,
  })

  // Rounds-Finisher (Spec §3.4): eine Runden-Übung, 2 × 3 min — nur wenn der
  // Pool eine rundentaugliche Übung hergibt, sonst Intervall-Verhalten.
  if (format === 'rounds') {
    const candidates = poolSlugs.filter((s) => ROUNDS_CONTINUOUS_SLUGS.includes(s)).sort()
    const pick = candidates.find((s) => s === 'heavy_bag_work')
      ?? candidates.find((s) => s === 'shadow_boxing')
      ?? candidates[offset % Math.max(1, candidates.length)]
    if (pick) return block([finisherExercise(pick, 0, 180, 60, 2)])
  }

  // Intervall (Monotonie-Fix Spec §3.4): sortiert bleibt der Pool, rotiert wird
  // der Startpunkt — statt des alten alphabetischen slice(0, 3).
  const sorted = [...poolSlugs].sort()
  const count = Math.min(3, sorted.length)
  const start = offset % sorted.length
  const picked = Array.from({ length: count }, (_, i) => sorted[(start + i) % sorted.length])
  const intervalFormat = CONDITIONING_FORMATS.interval_30_30
  return block(picked.map((slug, i) =>
    finisherExercise(slug, i, intervalFormat.work, intervalFormat.rest, Math.max(4, Math.round(intervalFormat.rounds / 2)))))
}

/** Shared conditioning pool filter (used by the standalone session and the finisher). */
export function conditioningPoolSlugs(exercises: V2Exercise[]): string[] {
  return exercises.filter(isConditioningExercise).sort(byIntensityThenSlug).map((e) => e.slug)
}
