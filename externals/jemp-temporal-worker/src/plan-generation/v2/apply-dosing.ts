// Regel-Dosierung anwenden (Spec 2026-12-01): einmal im Generator (überschreibt
// die LLM-Werte) und einmal beim Öffnen einer noch nicht gestarteten Session
// (jemp-api, dosing-route) — beide über dasselbe resolveDosing. Pure.

import {
  DosingRuleMissingError, deloadSets, resolveDosing,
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
  /** Generator v3 (Auffüllen, 18.12.): Sätze über der Regel. sets enthält sie
   *  schon; die Neu-Auflösung legt sie wieder auf (withExtraSets). Fehlt = 0. */
  extra_sets?: number
}

/** Höchstsätze einer Hauptübung mit Zusatzsätzen (18.12.): schwer 5, sonst 4. */
const EXTRA_SETS_CAP = { heavy: 5, other: 4 }

/** Sätze nach der Regel plus Zusatzsätze, gedeckelt — nie unter der Regel.
 *  maxSets: dosing_override.max_sets der Übung, deckelt auch die Zusatzsätze (19.12.). */
export function withExtraSets(sets: number, role: StrengthRole | null, extra: number, maxSets?: number | null): number {
  if (extra <= 0) return sets
  const cap = Math.min(role === 'heavy' ? EXTRA_SETS_CAP.heavy : EXTRA_SETS_CAP.other, maxSets ?? Infinity)
  return Math.max(sets, Math.min(sets + extra, cap))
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
  /** Generator v3: Deload auf reduced-Basis (Spielwochen-Tag), nur mit mode deload.
   *  beginner (18.12.): Hauptübungen (heavy/normal) eines Einsteigers → Rolle beginner.
   *  bodyweightSlugs (20.12.): Hauptübungen ohne Zusatzlast am Tag → ebenfalls Rolle
   *  beginner (3 × 8–10) — ein Split Squat mit Körpergewicht ist keine 3–5-Übung. */
  opts: { reducedBase?: boolean; beginner?: boolean; bodyweightSlugs?: ReadonlySet<string> } = {},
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
      const base = strengthRole(b.block_type, repeat ? null : e.pattern_emphasis)
      const asBeginner = opts.beginner || opts.bodyweightSlugs?.has(e.exercise_slug)
      const role = asBeginner && (base === 'heavy' || base === 'normal') ? 'beginner' : base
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

/** Deload (v3, 18.12.): nach applyDosingRules und den Zusatzsätzen die Sätze aller
 *  Zeilen im Modus deload halbieren (deloadSets) — dieselbe Reihenfolge wie die
 *  Neu-Auflösung in planSessionDosingUpdates. */
export function applyDeloadSets(blocks: Array<{ block_type: string; exercises: DosedExercise[] }>): void {
  for (const b of blocks) {
    for (const e of b.exercises ?? []) {
      const snap = (e as { resolved_dosing?: DosingSnapshot }).resolved_dosing
      if (snap?.mode !== 'deload') continue
      const sets = deloadSets(snap.sets)
      e.target_sets = sets
      ;(e as { resolved_dosing?: DosingSnapshot }).resolved_dosing = { ...snap, sets }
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
    if (snap.extra_sets) {
      next.sets = withExtraSets(r.sets, snap.role, snap.extra_sets, row.exercise.dosing_override?.max_sets)
      next.extra_sets = snap.extra_sets
    }
    if (snap.mode === 'deload') next.sets = deloadSets(next.sets)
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
