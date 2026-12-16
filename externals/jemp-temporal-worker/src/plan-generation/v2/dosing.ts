// Dosierung aus Regeln (Spec 2026-12-01): Sätze, Wiederholungen/Sekunden und
// Pause hängen an (Block-Typ, Ziel, Slot, Stufe, Einheit) — nie an der einzelnen
// Übung und nie am LLM. Pure; die Regeln kommen aus der Tabelle dosing_rules.
// DEPLOY-KOPPLUNG: jemp-api bundelt diese Datei (dosing-route).

import { STRENGTH_BLOCK_TYPES } from './pool'

export type DosingGoal = 'strength' | 'hypertrophy'
export type DosingMode = 'normal' | 'reduced' | 'deload'
export type DosingUnit = 'reps' | 'seconds'
/** Rolle eines Kraft-Slots in der Session — vergibt der Generator, nicht die Übung. */
export type StrengthRole = 'heavy' | 'normal' | 'light'

export type DosingRule = {
  block_type: string
  /** null = gilt unabhängig vom Ziel. */
  goal: DosingGoal | null
  slot: string
  stufe: 1 | 2 | 3
  unit: DosingUnit
  sets: number
  reps_min: number | null
  reps_max: number | null
  seconds: number | null
  rest_seconds: number
}

export type DosingExercise = {
  slug: string
  measurement_type: string | null
  laterality: string | null
  plyo_slot: string | null
  isometric_type: string | null
  dosing_override: { max_sets?: number; max_reps?: number } | null
}

export type ResolvedDosing = {
  sets: number
  unit: DosingUnit
  repsMin: number | null
  repsMax: number | null
  seconds: number | null
  restSeconds: number
  perSide: boolean
  stufe: 1 | 2 | 3
  slot: string
}

const FRAME_BLOCK_TYPES = new Set(['warmup', 'cooldown', 'mobility'])

/** Keine Regel für die Kombination. Es gibt bewusst KEINEN Standardwert —
 *  stille Defaults haben früher falsche Pausen erzeugt. */
export class DosingRuleMissingError extends Error {
  constructor(exerciseSlug: string, blockType: string, detail: string) {
    super(`Keine Dosierungsregel für "${exerciseSlug}" in Block "${blockType}": ${detail}`)
    this.name = 'DosingRuleMissingError'
  }
}

/** Einführungsrampe: 0–1 Abschlüsse → 1, 2–3 → 2, ab 4 → 3. reduced senkt um 1.
 *  reducedBase (v3, Deload einer Spielwochen-Woche): Stufe wie reduced. */
export function stufeFor(completedCount: number, mode: DosingMode, reducedBase = false): 1 | 2 | 3 {
  const base = Math.min(3, 1 + Math.floor(Math.max(0, completedCount) / 2))
  return Math.max(1, mode === 'reduced' || reducedBase ? base - 1 : base) as 1 | 2 | 3
}

/** Deload (Generator v3, Woche 4): ab 4 Sätzen ×0,65 aufgerundet, bei 2–3 ein Satz weniger, 1 bleibt. */
export function deloadSets(sets: number): number {
  return sets >= 4 ? Math.ceil(sets * 0.65) : sets >= 2 ? sets - 1 : sets
}

/** Slot der Übung im Block; null = die Übung trägt das nötige Merkmal nicht. */
export function dosingSlot(exercise: DosingExercise, blockType: string, role?: StrengthRole | null): string | null {
  if (blockType === 'plyo') return exercise.plyo_slot
  // Rahmen-Blöcke kennen keine Isometrie-Slots: ein Deep Squat Hold im
  // Cooldown ist dort eine Dehnung und läuft über `default`.
  if (FRAME_BLOCK_TYPES.has(blockType)) return 'default'
  if (exercise.isometric_type) return `isometric_${exercise.isometric_type}`
  if (STRENGTH_BLOCK_TYPES.has(blockType)) return role ?? null
  return 'default'
}

/** `duration` → Sekunden, sonst Wiederholungen. reps_or_duration darf auf die
 *  Sekunden-Regel ausweichen, wenn der Block keine Wdh.-Regel kennt (Cooldown). */
function unitCandidates(measurementType: string | null): DosingUnit[] {
  switch (measurementType) {
    case 'duration': return ['seconds']
    case 'reps': return ['reps']
    case 'reps_or_duration': return ['reps', 'seconds']
    default: return []
  }
}

export function resolveDosing(args: {
  exercise: DosingExercise
  blockType: string
  goal: DosingGoal
  completedCount: number
  mode: DosingMode
  rules: DosingRule[]
  /** Nur Kraftblöcke: die Rolle des Slots, den die Übung füllt. */
  role?: StrengthRole | null
  /** Generator v3, nur mit mode deload: die Woche davor lief reduced
   *  (Spielwoche/Kompakt). Deload setzt dann auf deren Dosierung auf —
   *  Stufe −1 und Sätze wie reduced, danach deloadSets. */
  reducedBase?: boolean
}): ResolvedDosing {
  const { exercise, blockType, goal, completedCount, mode, rules, role } = args
  const reducedBase = mode === 'deload' && args.reducedBase === true
  const stufe = stufeFor(completedCount, mode, reducedBase)

  const slot = dosingSlot(exercise, blockType, role)
  if (!slot) throw new DosingRuleMissingError(exercise.slug, blockType, 'kein Slot (plyo_slot bzw. Rolle fehlt)')

  const units = unitCandidates(exercise.measurement_type)
  const find = (g: DosingGoal | null, unit: DosingUnit) => rules.find((r) =>
    r.block_type === blockType && r.goal === g && r.slot === slot && r.stufe === stufe && r.unit === unit)
  let rule: DosingRule | undefined
  for (const unit of units) {
    rule = find(goal, unit) ?? find(null, unit)
    if (rule) break
  }
  if (!rule) {
    throw new DosingRuleMissingError(exercise.slug, blockType,
      `goal=${goal}, slot=${slot}, stufe=${stufe}, unit=${units.join('|') || exercise.measurement_type}`)
  }

  // reduced: Volumen runter, Intensität bleibt — ein Satz weniger, nie unter 2
  // (Ein-Satz-Regeln bleiben, wie sie sind).
  // deload: Stufe bleibt, nur die Sätze sinken (deloadSets), vor dem Deckel.
  const reducedSets = (n: number) => (n > 2 ? n - 1 : n)
  let sets = mode === 'deload' ? deloadSets(reducedBase ? reducedSets(rule.sets) : rule.sets)
    : mode === 'reduced' ? reducedSets(rule.sets) : rule.sets
  let repsMin = rule.reps_min
  let repsMax = rule.reps_max

  const cap = exercise.dosing_override
  if (cap?.max_sets != null) sets = Math.min(sets, cap.max_sets)
  if (cap?.max_reps != null) {
    if (repsMin != null) repsMin = Math.min(repsMin, cap.max_reps)
    if (repsMax != null) repsMax = Math.min(repsMax, cap.max_reps)
  }

  return {
    sets, unit: rule.unit, repsMin, repsMax, seconds: rule.seconds,
    restSeconds: rule.rest_seconds,
    perSide: exercise.laterality === 'unilateral' || exercise.laterality === 'alternating',
    stufe, slot,
  }
}
