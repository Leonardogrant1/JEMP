// Lasten aus dem Code (03.12.): Das Gewicht einer Übung kommt nicht mehr vom
// LLM, sondern aus (a) dem letzten geloggten Gewicht, (b) dem 1RM aus dem
// Assessment, (c) gar nicht — dann zeigt die App nur einen Hinweis. Einmal im
// Generator und einmal beim Öffnen einer noch nicht gestarteten Session
// (jemp-api, dosing-route), beide über dasselbe resolveLoad. Pure.
// DEPLOY-KOPPLUNG: jemp-api bundelt diese Datei (dosing-route).

import { STRENGTH_BLOCK_TYPES } from './pool'

/** Blöcke, in denen der Code die Last setzt. Warm-up, Cooldown, Plyo, Sprint
 *  und Conditioning behalten ihren bisherigen Weg. */
export const LOAD_BLOCK_TYPES = new Set([...STRENGTH_BLOCK_TYPES, 'accessory', 'optional', 'core'])

export type LoadSource = 'log' | 'one_rm' | 'hint'

/** Was die Auflösung in die Zeile geschrieben hat. `hint` = keine Zahl: die
 *  App zeigt „Wähle ein Gewicht, mit dem du … schaffst"; in der Zeile steht
 *  dann der interne Anstrengungswert, der dem User nie begegnet. */
export type LoadSnapshot = {
  type: 'kg' | 'rpe'
  value: number
  source: LoadSource
  /** Generator v3: Zeile im Power-Block, aufgelöst über resolvePowerLoad. Die
   *  Dosierungs-Route erkennt daran, dass sie die Zeile genauso auflösen muss. */
  power?: true
}

export type LoadExercise = {
  /** Schwerster Satz der letzten abgeschlossenen Session dieser Übung. */
  lastSet?: {
    weight: number
    reps: number | null
    /** Blocktyp, aus dem der Satz stammt (nur v3 wertet ihn aus: Power-Block). */
    blockType?: string | null
  } | null
  /** 1RM aus dem Assessment (exercises.one_rm_metric_id), in kg. */
  oneRm?: number | null
  /** Gewicht kommt zum Körpergewicht dazu (Weighted Pull-Up). */
  addsBodyweight?: boolean
}

/** Reist als Temporal-Payload — nur beladbare Übungen der Session. Eine Übung,
 *  die hier fehlt, ist eine Körpergewichtsübung und bleibt unberührt. */
export type LoadContext = {
  bodyweightKg: number | null
  exercises: Record<string, LoadExercise>
}

/** Die Formel (Brzycki) trägt nur bis 12 Wiederholungen — dieselbe Grenze wie
 *  bei den Bestwerten. */
const MAX_FORMULA_REPS = 12
/** „Noch 1–2 im Tank": gerechnet wird auf reps_max + 2. */
const REPS_IN_RESERVE = 2
const STEP_KG = 2.5

const roundToStep = (kg: number) => Math.round(kg / STEP_KG) * STEP_KG

/** Deload (Generator v3, Woche 4): Gewicht 10 % unter dem Woche-3-Wert. */
export const DELOAD_LOAD_FACTOR = 0.9

/** kg → 10 % weniger, auf 2,5 kg gerundet; rpe und Werte, die auf 0 fielen, bleiben. */
export function deloadLoad(snap: LoadSnapshot): LoadSnapshot {
  if (snap.type !== 'kg') return snap
  const value = roundToStep(snap.value * DELOAD_LOAD_FACTOR)
  return value > 0 ? { ...snap, value } : snap
}

// ── Last im Power-Block (Generator v3, Spec §5.6) ──────────────────────────

/** Block, in dem v3 die Power-Übungen (Cleans, Snatch, Jerk, Swings) dosiert. */
export const POWER_BLOCK_TYPE = 'plyo'
/** Explosiv-taugliche Last: Anteil des geschätzten 1RM. */
export const POWER_LOAD_FACTOR = 0.6
/** Nur an diesem Equipment gibt es im Power-Block eine kg-Vorgabe. Medball,
 *  Platte, Kabel und Körpergewicht bleiben bodyweight. */
export const POWER_LOAD_EQUIPMENT = new Set(['barbell', 'dumbbell', 'kettlebell', 'landmine'])

/** kg im Power-Block nur für geladene Lifts (power_type ballistic: Cleans,
 *  Snatch, Jerk, Swings) mit Power-Equipment. Plyometric mit Last (Drop
 *  Catches) bleibt bodyweight — dort wird keine Last projiziert (Spec §5.6). */
export const isPowerLoadable = (equipmentSlugs: string[], powerType: string | null | undefined): boolean =>
  powerType === 'ballistic' && equipmentSlugs.some((s) => POWER_LOAD_EQUIPMENT.has(s))

/**
 * Last einer Power-Zeile (nur v3):
 * 1. letzter Satz aus einem Power-Block → Gewicht übernehmen (wächst mit dem Log),
 * 2. sonst letzter Satz aus einem anderen Block → Brzycki-1RM (≤ 12 Wdh.) × 0,6,
 * 3. sonst Assessment-1RM × 0,6,
 * 4. sonst Hinweis.
 * Keine „Reps + 2"-Umrechnung wie in der Kraft-Formel. Ergibt ein Schritt
 * keinen Wert > 0, gilt der nächste.
 */
export function resolvePowerLoad(args: { exercise: LoadExercise; bodyweightKg: number | null }): LoadSnapshot {
  const { exercise, bodyweightKg } = args
  const extra = exercise.addsBodyweight ? bodyweightKg : 0
  const fromOneRm = (oneRmTotal: number): number | null => {
    if (extra == null) return null
    const value = roundToStep(oneRmTotal * POWER_LOAD_FACTOR - extra)
    return value > 0 ? value : null
  }

  const last = exercise.lastSet
  if (last && last.weight > 0) {
    if (last.blockType === POWER_BLOCK_TYPE) return { type: 'kg', value: last.weight, source: 'log', power: true }
    const convertible = last.reps != null && last.reps > 0 && last.reps <= MAX_FORMULA_REPS && extra != null
    const value = convertible ? fromOneRm((last.weight + extra!) * 36 / (37 - last.reps!)) : null
    if (value != null) return { type: 'kg', value, source: 'log', power: true }
  }

  if (exercise.oneRm != null && exercise.oneRm > 0 && extra != null) {
    const value = fromOneRm(exercise.oneRm + extra)
    if (value != null) return { type: 'kg', value, source: 'one_rm', power: true }
  }

  return { type: 'rpe', value: 6, source: 'hint', power: true }
}

export function resolveLoad(args: {
  blockType: string
  repsMin: number | null
  repsMax: number | null
  exercise: LoadExercise
  bodyweightKg: number | null
}): LoadSnapshot {
  const { blockType, repsMin, repsMax, exercise, bodyweightKg } = args
  const target = repsMax != null && repsMax > 0 ? repsMax + REPS_IN_RESERVE : null
  const extra = exercise.addsBodyweight ? bodyweightKg : 0
  /** Gewicht für `target` Wiederholungen aus einem 1RM der Gesamtlast. */
  const fromOneRm = (oneRmTotal: number): number | null => {
    if (target == null || target > MAX_FORMULA_REPS || extra == null) return null
    const value = roundToStep(oneRmTotal * (37 - target) / 36 - extra)
    return value > 0 ? value : null
  }

  const last = exercise.lastSet
  if (last && last.weight > 0) {
    const inSpan = last.reps != null && repsMin != null && repsMax != null && last.reps >= repsMin && last.reps <= repsMax
    const convertible = last.reps != null && last.reps > 0 && last.reps <= MAX_FORMULA_REPS && !inSpan && extra != null
    const converted = convertible ? fromOneRm((last.weight + extra!) * 36 / (37 - last.reps!)) : null
    return { type: 'kg', value: converted ?? last.weight, source: 'log' }
  }

  if (exercise.oneRm != null && exercise.oneRm > 0 && extra != null) {
    const value = fromOneRm(exercise.oneRm + extra)
    if (value != null) return { type: 'kg', value, source: 'one_rm' }
  }

  return { type: 'rpe', value: STRENGTH_BLOCK_TYPES.has(blockType) ? 7 : 6, source: 'hint' }
}

/** Baut aus den DB-Zeilen die Last-Eingaben je Übungs-ID: jüngster 1RM-Wert
 *  der zugeordneten Metrik und schwerster Satz der letzten Session. */
export function buildLoadInputs(args: {
  exercises: Array<{ id: string; one_rm_metric_id?: string | null; load_adds_bodyweight?: boolean | null }>
  /** block_type: Blocktyp des Satzes (fn_exercise_last_top_sets); fehlt er, bleibt die Eingabe wie bisher. */
  topSets: Array<{ exercise_id: string; load_value: number | string; reps: number | null; block_type?: string | null }>
  /** Neueste zuerst. */
  oneRmEntries: Array<{ metric_id: string; value: number | string }>
}): Map<string, LoadExercise> {
  const oneRmByMetric = new Map<string, number>()
  for (const entry of args.oneRmEntries) {
    if (!oneRmByMetric.has(entry.metric_id)) oneRmByMetric.set(entry.metric_id, Number(entry.value))
  }
  const topSetByExercise = new Map(args.topSets.map((t) => [t.exercise_id, {
    weight: Number(t.load_value), reps: t.reps, ...(t.block_type ? { blockType: t.block_type } : {}),
  }]))
  const inputs = new Map<string, LoadExercise>()
  for (const e of args.exercises) {
    const lastSet = topSetByExercise.get(e.id)
    const oneRm = e.one_rm_metric_id ? oneRmByMetric.get(e.one_rm_metric_id) : undefined
    if (!lastSet && oneRm == null && !e.load_adds_bodyweight) continue
    inputs.set(e.id, {
      ...(lastSet ? { lastSet } : {}), ...(oneRm != null ? { oneRm } : {}),
      ...(e.load_adds_bodyweight ? { addsBodyweight: true } : {}),
    })
  }
  return inputs
}

type LoadedExercise = {
  exercise_slug: string
  target_reps_min: number
  target_reps_max: number
  target_distance_meters?: number | null
  target_load_type: string
  target_load_value: number
}

const positive = (n: number | null | undefined) => (n != null && n > 0 ? n : null)

/** Überschreibt die Last aller beladbaren Übungen in den LOAD_BLOCK_TYPES.
 *  Läuft NACH applyDosingRules (braucht die gesetzten Wiederholungen).
 *  `powerSlugs` (nur v3): Übungen mit kg-fähigem Power-Equipment bekommen im
 *  Power-Block eine Last über resolvePowerLoad. Ohne die Option (v2) bleibt
 *  der Power-Block unberührt. */
export function applyLoads(
  blocks: Array<{ block_type: string; exercises: LoadedExercise[] }>,
  ctx: LoadContext,
  opts: { powerSlugs?: ReadonlySet<string> } = {},
): void {
  for (const b of blocks) {
    if (opts.powerSlugs && b.block_type === POWER_BLOCK_TYPE) {
      for (const e of b.exercises ?? []) {
        if (!opts.powerSlugs.has(e.exercise_slug) || (e.target_distance_meters ?? 0) > 0) continue
        const snap = resolvePowerLoad({ exercise: ctx.exercises[e.exercise_slug] ?? {}, bodyweightKg: ctx.bodyweightKg })
        e.target_load_type = snap.type
        e.target_load_value = snap.value
        ;(e as any).resolved_load = snap
      }
      continue
    }
    if (!LOAD_BLOCK_TYPES.has(b.block_type)) continue
    for (const e of b.exercises ?? []) {
      const exercise = ctx.exercises[e.exercise_slug]
      if (!exercise || (e.target_distance_meters ?? 0) > 0) continue
      const snap = resolveLoad({
        blockType: b.block_type, repsMin: positive(e.target_reps_min), repsMax: positive(e.target_reps_max),
        exercise, bodyweightKg: ctx.bodyweightKg,
      })
      e.target_load_type = snap.type
      e.target_load_value = snap.value
      ;(e as any).resolved_load = snap
    }
  }
}

// ── Neu-Auflösung beim Öffnen einer Session ─────────────────────────────────

export type SessionLoadRow = {
  id: string
  exercise_id: string
  block_type: string
  measurement_type: string | null
  target_reps_min: number | null
  target_reps_max: number | null
  target_distance_meters: number | null
  target_load_type: string | null
  target_load_value: number | null
  resolved_load: LoadSnapshot | null
  /** Woche-4-Zeile eines v3-Plans (Snapshot-Modus deload): Last 10 % unter dem aufgelösten Wert. */
  deload?: boolean
}

export type SessionLoadPatch = {
  target_load_type: LoadSnapshot['type']
  target_load_value: number
  resolved_load: LoadSnapshot
}

/** Altplan-Zeile (vor dem 05.12. erzeugt): kein Schnappschuss, aber eine Last
 *  vom Modell — also eine beladbare Übung. Körpergewicht & Co. bleiben draußen. */
export const isLegacyLoadRow = (row: Pick<SessionLoadRow, 'resolved_load' | 'target_load_type'>) =>
  !row.resolved_load && (row.target_load_type === 'rpe' || row.target_load_type === 'kg')

/** v3-Power-Zeile: Power-Block mit power-Schnappschuss. v2-Pläne haben ihn nie. */
export const isPowerLoadRow = (row: Pick<SessionLoadRow, 'block_type' | 'resolved_load'>) =>
  row.block_type === POWER_BLOCK_TYPE && row.resolved_load?.power === true

/**
 * Updates für eine noch nicht gestartete Session nach aktuellem Log-Stand.
 * - Zeilen, deren Last vom Schnappschuss abweicht (Tausch, manuell,
 *   Verletzungs-Kappung), bleiben.
 * - Altpläne ohne Schnappschuss: `rpe` wird immer aufgelöst (dem User nie
 *   sichtbar), eine kg-Zahl des Modells nur durch Log oder 1RM ersetzt — nie
 *   durch den Hinweis. Ohne Last vom Modell (Körpergewicht) bleibt die Zeile.
 * - Idempotent: gleicher Stand → keine Updates.
 */
export function planSessionLoadUpdates(
  rows: SessionLoadRow[],
  args: { bodyweightKg: number | null; exercisesById: Record<string, LoadExercise> },
): Array<{ id: string; patch: SessionLoadPatch }> {
  const updates: Array<{ id: string; patch: SessionLoadPatch }> = []
  for (const row of rows) {
    const snap = row.resolved_load
    const legacy = isLegacyLoadRow(row)
    const exercise = args.exercisesById[row.exercise_id]
    const power = isPowerLoadRow(row)
    if ((!snap && !legacy) || !exercise || (!power && !LOAD_BLOCK_TYPES.has(row.block_type))) continue
    if (snap && (row.target_load_type !== snap.type || (row.target_load_value ?? 0) !== snap.value)) continue
    if (row.measurement_type === 'distance' || (row.target_distance_meters ?? 0) > 0) continue
    // Power-Zeilen wie im Generator (resolvePowerLoad), sonst spränge die Last beim Öffnen.
    const resolved = power
      ? resolvePowerLoad({ exercise, bodyweightKg: args.bodyweightKg })
      : resolveLoad({
        blockType: row.block_type, repsMin: positive(row.target_reps_min), repsMax: positive(row.target_reps_max),
        exercise, bodyweightKg: args.bodyweightKg,
      })
    const next = row.deload ? deloadLoad(resolved) : resolved
    if (snap && next.type === snap.type && next.value === snap.value && next.source === snap.source) continue
    if (legacy && row.target_load_type === 'kg' && next.source === 'hint') continue
    updates.push({ id: row.id, patch: { target_load_type: next.type, target_load_value: next.value, resolved_load: next } })
  }
  return updates
}
