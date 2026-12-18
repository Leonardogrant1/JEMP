// Vorgaben-Ableitung beim Swap (Spec 2026-10-19 §3): Satzschema/Pause bleiben
// vom Slot, Last + Mess-Typ werden übungsgerecht gesetzt — Parität zu
// fixInvalidLoads im Worker (Kraft RPE 7, Rest RPE 6; bodyweight = null,
// weil der Swap-Patch direkt in die DB schreibt — CHECK >= 0).
import { AMRAP_BLOCK_TYPES, STRENGTH_BLOCK_TYPES } from '../../../jemp-temporal-worker/src/plan-generation/v2/pool'

export type CurrentPrescription = {
  target_sets: number | null; target_reps_min: number | null; target_reps_max: number | null
  target_duration_seconds: number | null; target_distance_meters: number | null
  target_rest_seconds: number | null; target_load_type: string | null; target_load_value: number | null
  is_amrap: boolean; target_rounds: number | null
}
export type SwapCandidateMeta = { measurement_type: string | null; requiresEquipment: boolean }

export function derivePrescription(
  current: CurrentPrescription, candidate: SwapCandidateMeta, blockType: string,
): CurrentPrescription {
  const p: CurrentPrescription = {
    ...current,
    target_reps_min: null, target_reps_max: null,
    target_duration_seconds: null, target_distance_meters: null,
  }
  const m = candidate.measurement_type ?? 'reps'
  const currentIsTimed = (current.target_duration_seconds ?? 0) > 0
  if (m === 'duration' || (m === 'reps_or_duration' && currentIsTimed)) {
    p.target_duration_seconds = currentIsTimed ? current.target_duration_seconds : 30
  } else if (m === 'distance') {
    // Meter nur fürs Assessment (17.12.): ein Lauf = 1 Wdh., die Sätze sind die Anzahl
    p.target_reps_min = 1; p.target_reps_max = 1
  } else {
    p.target_reps_min = current.target_reps_min ?? 8
    p.target_reps_max = current.target_reps_max ?? 12
  }
  if (!candidate.requiresEquipment) {
    // DB-fertig: null statt des Generator-Sentinels -1 — savePlan nullt -1
    // vor dem Insert, der Swap-Patch schreibt aber direkt (QA 20.10.: CHECK
    // target_load_value >= 0 schlug fehl, Swap wirkungslos).
    p.target_load_type = 'bodyweight'; p.target_load_value = null
  } else if (current.target_load_type !== 'rpe') {
    // Finding 3: jeder Nicht-RPE-Ausgangswert (bodyweight/kg/percent_1rm/pace/null)
    // ist für einen Geräte-Kandidaten bedeutungslos (z.B. Plank → Kurzhantel-
    // Übung darf nicht als "bodyweight" stehen bleiben) — auf RPE normalisieren.
    // Ist die aktuelle Zeile schon RPE, bleibt ihr Wert erhalten (kein Downgrade).
    p.target_load_type = 'rpe'
    p.target_load_value = STRENGTH_BLOCK_TYPES.has(blockType) ? 7 : 6
  }
  // AMRAP-Parität zu flagAmrapExercises (Worker): Bodyweight-Reps in Kraft-/
  // Core-Blöcken geht bis kurz vors Versagen. Nicht vom Ausgangswert erben —
  // ein Tausch auf Gerät oder Duration muss das Flag auch löschen.
  p.is_amrap = AMRAP_BLOCK_TYPES.has(blockType) && m !== 'distance'
    && p.target_load_type === 'bodyweight'
    && ((p.target_reps_min ?? 0) > 0 || (p.target_reps_max ?? 0) > 0)
  return p
}
