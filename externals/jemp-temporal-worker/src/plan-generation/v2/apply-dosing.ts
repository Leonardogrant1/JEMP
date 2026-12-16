// Regel-Dosierung anwenden (Spec 2026-12-01): einmal im Generator (überschreibt
// die LLM-Werte) und einmal beim Öffnen einer noch nicht gestarteten Session
// (jemp-api, dosing-route) — beide über dasselbe resolveDosing. Pure.

import {
  DosingRuleMissingError, resolveDosing,
  type DosingExercise, type DosingGoal, type DosingMode, type DosingRule, type ResolvedDosing, type StrengthRole,
} from './dosing'
import { STRENGTH_BLOCK_TYPES } from './pool'

/** Blöcke, die über dosing_rules laufen. Sprint, COD und Conditioning sind im
 *  Code dosiert. Die mobility-Regel ist angelegt, die Mobility-Session baut
 *  ihre Struktur aber weiter selbst. */
export const RULE_DOSED_BLOCK_TYPES = new Set(['warmup', 'plyo', 'lower_strength', 'upper_strength', 'core', 'accessory', 'optional', 'cooldown'])

/** Reist als Temporal-Payload in den Session-Schritt — darum plain JSON und
 *  nur die Übungen der Pools dieser Session. */
export type DosingContext = {
  goal: DosingGoal
  rules: DosingRule[]
  /** Abgeschlossene Sessions je Übung (letzte 6 Wochen, max. 4). Fehlt = 0. */
  completedBySlug: Record<string, number>
  exercises: Record<string, DosingExercise>
}

/** Was die Auflösung in eine Zeile geschrieben hat — plus Modus und Rolle, damit
 *  die Neu-Auflösung beim Öffnen dieselben Eingaben hat wie der Generator. */
export type DosingSnapshot = {
  sets: number
  reps_min: number | null
  reps_max: number | null
  seconds: number | null
  rest_seconds: number
  stufe: 1 | 2 | 3
  mode: DosingMode
  role: StrengthRole | null
  /** Nur v3-Deload (mode deload) einer Spielwochen-Woche: Dosierung auf der
   *  reduced-Basis (resolveDosing reducedBase). Fehlt = false. */
  reduced_base?: true
}

type DosedExercise = {
  exercise_slug: string
  target_sets: number
  target_reps_min: number
  target_reps_max: number
  target_duration_seconds: number
  target_distance_meters?: number | null
  target_rest_seconds: number
  pattern_emphasis?: string | null
  assigned_pattern?: string | null
}

const isDistance = (measurementType: string | null, distanceMeters?: number | null) =>
  measurementType === 'distance' || (distanceMeters ?? 0) > 0

/** Rolle im Kraftblock: das zugeordnete Muster trägt heavy/normal; eine Übung
 *  ohne Zuordnung ist die Ergänzung des Blocks → light. */
function strengthRole(blockType: string, patternEmphasis?: string | null): StrengthRole | null {
  if (!STRENGTH_BLOCK_TYPES.has(blockType)) return null
  return patternEmphasis === 'heavy' || patternEmphasis === 'normal' ? patternEmphasis : 'light'
}

const snapshotOf = (r: ResolvedDosing, mode: DosingMode, role: StrengthRole | null, reducedBase = false): DosingSnapshot => ({
  sets: r.sets, reps_min: r.repsMin, reps_max: r.repsMax, seconds: r.seconds,
  rest_seconds: r.restSeconds, stufe: r.stufe, mode, role,
  ...(reducedBase && mode === 'deload' ? { reduced_base: true as const } : {}),
})

/** Überschreibt Sätze, Wdh./Sekunden und Pause aller regel-dosierten Blöcke.
 *  Läuft nach attachPatternAssignment (braucht pattern_emphasis). Wirft bei
 *  fehlender Regel — die Pools sind vorab per dosableInBlock gefiltert, ein
 *  Fehler hier heißt: Katalog und Regeln passen nicht zusammen. */
export function applyDosingRules(
  blocks: Array<{ block_type: string; exercises: DosedExercise[] }>,
  ctx: DosingContext,
  mode: DosingMode,
  /** Generator v3: Deload auf reduced-Basis (Spielwochen-Tag), nur mit mode deload. */
  opts: { reducedBase?: boolean } = {},
): void {
  const reducedBase = mode === 'deload' && opts.reducedBase === true
  for (const b of blocks) {
    if (!RULE_DOSED_BLOCK_TYPES.has(b.block_type)) continue
    // Ein Muster hat EINE Hauptübung: wählt das LLM eine zweite Übung desselben
    // Musters, ist sie die Ergänzung (light) — sonst stünden zwei 4×3–5-Lifts
    // mit 3 Minuten Pause hintereinander.
    const patternsServed = new Set<string>()
    for (const e of b.exercises ?? []) {
      const exercise = ctx.exercises[e.exercise_slug]
      if (!exercise) throw new DosingRuleMissingError(e.exercise_slug, b.block_type, 'Übung fehlt im Dosierungs-Kontext')
      if (isDistance(exercise.measurement_type, e.target_distance_meters)) continue
      const repeat = !!e.assigned_pattern && patternsServed.has(e.assigned_pattern)
      if (e.assigned_pattern) patternsServed.add(e.assigned_pattern)
      const role = strengthRole(b.block_type, repeat ? null : e.pattern_emphasis)
      const r = resolveDosing({
        exercise, blockType: b.block_type, goal: ctx.goal, mode, role, rules: ctx.rules,
        completedCount: ctx.completedBySlug[e.exercise_slug] ?? 0, reducedBase,
      })
      e.target_sets = r.sets
      e.target_reps_min = r.repsMin ?? 0
      e.target_reps_max = r.repsMax ?? 0
      e.target_duration_seconds = r.seconds ?? 0
      e.target_rest_seconds = r.restSeconds
      ;(e as any).resolved_dosing = snapshotOf(r, mode, role, reducedBase)
    }
  }
}

/** Daten-Gate für die Pools: Gibt es für die Übung in diesem Block überhaupt
 *  eine Regel? Geprüft auf Stufe 1 mit Rolle normal — die Regeln sind über
 *  Stufen und Rollen vollständig, Lücken entstehen nur über Slot und Einheit. */
export function dosableInBlock(
  exercise: DosingExercise, blockType: string, ctx: Pick<DosingContext, 'goal' | 'rules'>,
): boolean {
  if (!RULE_DOSED_BLOCK_TYPES.has(blockType)) return true
  if (isDistance(exercise.measurement_type)) return true
  try {
    resolveDosing({ exercise, blockType, goal: ctx.goal, completedCount: 0, mode: 'normal', role: 'normal', rules: ctx.rules })
    return true
  } catch (err) {
    if (err instanceof DosingRuleMissingError) return false
    throw err
  }
}

// ── Neu-Auflösung beim Öffnen einer Session ─────────────────────────────────

export type SessionDosingRow = {
  id: string
  exercise_id: string
  block_type: string
  exercise: DosingExercise
  target_sets: number | null
  target_reps_min: number | null
  target_reps_max: number | null
  target_duration_seconds: number | null
  target_distance_meters: number | null
  target_rest_seconds: number | null
  resolved_dosing: DosingSnapshot | null
}

export type SessionDosingPatch = {
  target_sets: number
  target_reps_min: number | null
  target_reps_max: number | null
  target_duration_seconds: number | null
  target_rest_seconds: number
  resolved_dosing: DosingSnapshot
}

const same = (a: number | null | undefined, b: number | null | undefined) => (a ?? 0) === (b ?? 0)

/** Stehen in der Zeile noch die Werte, die die Auflösung hineingeschrieben hat? */
function untouched(row: SessionDosingRow, snap: DosingSnapshot): boolean {
  return same(row.target_sets, snap.sets) && same(row.target_reps_min, snap.reps_min)
    && same(row.target_reps_max, snap.reps_max) && same(row.target_duration_seconds, snap.seconds)
    && same(row.target_rest_seconds, snap.rest_seconds)
}

/**
 * Updates für eine noch nicht gestartete Session nach aktuellem Log-Stand.
 * - Zeilen ohne Schnappschuss (Altpläne, Sprint, Conditioning) bleiben.
 * - Zeilen, deren Werte vom Schnappschuss abweichen (Tausch, manuell), bleiben.
 * - Idempotent: gleiche Logs → keine Updates.
 * Fehlt eine Regel, wird die Zeile gemeldet und übersprungen — das Öffnen
 * einer Session darf daran nicht scheitern.
 */
export function planSessionDosingUpdates(
  rows: SessionDosingRow[],
  args: {
    goal: DosingGoal
    rules: DosingRule[]
    completedByExerciseId: Record<string, number>
    onMissingRule?: (message: string) => void
  },
): Array<{ id: string; patch: SessionDosingPatch }> {
  const updates: Array<{ id: string; patch: SessionDosingPatch }> = []
  for (const row of rows) {
    const snap = row.resolved_dosing
    if (!snap || !untouched(row, snap)) continue
    if (isDistance(row.exercise.measurement_type, row.target_distance_meters)) continue
    let r: ResolvedDosing
    try {
      r = resolveDosing({
        exercise: row.exercise, blockType: row.block_type, goal: args.goal, mode: snap.mode, role: snap.role,
        rules: args.rules, completedCount: args.completedByExerciseId[row.exercise_id] ?? 0,
        reducedBase: snap.reduced_base === true,
      })
    } catch (err) {
      if (!(err instanceof DosingRuleMissingError)) throw err
      args.onMissingRule?.(err.message)
      continue
    }
    const next = snapshotOf(r, snap.mode, snap.role, snap.reduced_base === true)
    if (untouched(row, next)) continue
    updates.push({
      id: row.id,
      patch: {
        target_sets: next.sets, target_reps_min: next.reps_min, target_reps_max: next.reps_max,
        target_duration_seconds: next.seconds, target_rest_seconds: next.rest_seconds,
        resolved_dosing: next,
      },
    })
  }
  return updates
}
