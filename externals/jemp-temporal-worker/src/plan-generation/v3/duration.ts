// Generator v3: Dauer einer Trainingseinheit aus ihren dosierten Zeilen (18.12.,
// Spec session-fill §1). Ersetzt die Block-Pauschale: je Übung
// Sätze × Arbeit + (Sätze − 1) × Pause + Übergang. Kondition: Runden × (Arbeit +
// Pause) je Station. Gilt für Trainings-, Sprint-, Konditions- und Mobility-Sessions. Pure.

export type DurationRow = {
  exercise_slug: string
  target_sets: number
  target_reps_min: number
  target_reps_max: number
  target_duration_seconds: number
  target_distance_meters?: number | null
  target_rest_seconds: number
  pattern_emphasis?: string | null
  target_rounds?: number | null
}

export type DurationMeta = {
  /** Übungen pro Seite (unilateral/alternating): Arbeitszeit × 2. */
  perSideSlugs: Set<string>
  /** Leiter-Drills: eine Wdh. ist eine Leiterlänge. */
  footworkSlugs: Set<string>
}

const STRENGTH_BLOCKS = new Set(['lower_strength', 'upper_strength'])
const FRAME_BLOCKS = new Set(['warmup', 'cooldown'])
/** Mobility-Session: ein Block, Pausen zählen, Übergang wie im Rahmen. */
const MOBILITY_BLOCK = 'mobility'

/** Sekunden Arbeit je Wiederholung. */
const SECONDS_PER_REP = { heavy: 4, strength: 3, plyo: 2, other: 3 }
/** Eine Leiterlänge: im Warm-up mit Zurückgehen (keine Pause), im Plyo-Block nur der Drill. */
const LADDER_LENGTH_SECONDS = { frame: 20, main: 8 }
/** Läufe (Sprint, Distanz-Zeilen): ~5 m/s inkl. Antritt. */
const METERS_PER_SECOND = 5
/** Übergang je Übung: Aufbau, Aufwärmsätze, Platzwechsel. */
const TRANSITION_SECONDS = { heavy: 90, strength: 60, plyo: 45, sprint: 45, frame: 15, other: 30 }

const midReps = (r: DurationRow): number => {
  const min = r.target_reps_min > 0 ? r.target_reps_min : 0
  const max = r.target_reps_max > 0 ? r.target_reps_max : min
  return (min + max) / 2
}

/** Sekunden einer Übung inkl. Übergang. */
export function exerciseSeconds(row: DurationRow, blockType: string, meta: DurationMeta): number {
  const heavy = STRENGTH_BLOCKS.has(blockType) && row.pattern_emphasis === 'heavy'
  const frame = FRAME_BLOCKS.has(blockType)
  const perRep = meta.footworkSlugs.has(row.exercise_slug)
    ? (frame ? LADDER_LENGTH_SECONDS.frame : LADDER_LENGTH_SECONDS.main)
    : heavy ? SECONDS_PER_REP.heavy
      : STRENGTH_BLOCKS.has(blockType) ? SECONDS_PER_REP.strength
        : blockType === 'plyo' ? SECONDS_PER_REP.plyo : SECONDS_PER_REP.other
  let work = row.target_duration_seconds > 0 ? row.target_duration_seconds
    : (row.target_distance_meters ?? 0) > 0 ? row.target_distance_meters! / METERS_PER_SECOND
      : midReps(row) * perRep
  if (meta.perSideSlugs.has(row.exercise_slug)) work *= 2
  const sets = Math.max(1, row.target_sets)
  const rest = frame ? 0 : Math.max(0, row.target_rest_seconds)
  const transition = heavy ? TRANSITION_SECONDS.heavy
    : STRENGTH_BLOCKS.has(blockType) ? TRANSITION_SECONDS.strength
      : blockType === 'plyo' ? TRANSITION_SECONDS.plyo
        : blockType === 'sprint' || blockType === 'cod' ? TRANSITION_SECONDS.sprint
          : frame || blockType === MOBILITY_BLOCK ? TRANSITION_SECONDS.frame : TRANSITION_SECONDS.other
  // Kondition: jede Runde Arbeit + Pause (Intervall-Pausen gehören zum Format).
  if (blockType === 'conditioning') {
    const rounds = (row.target_rounds ?? 0) > 0 ? row.target_rounds! : 1
    return rounds * sets * (work + rest) + transition
  }
  return sets * work + (sets - 1) * rest + transition
}

/** Minuten einer Session (gerundet). */
export function sessionMinutes(
  blocks: Array<{ block_type: string; exercises: DurationRow[] }>,
  meta: DurationMeta,
): number {
  let seconds = 0
  for (const b of blocks) for (const e of b.exercises) seconds += exerciseSeconds(e, b.block_type, meta)
  return Math.round(seconds / 60)
}
