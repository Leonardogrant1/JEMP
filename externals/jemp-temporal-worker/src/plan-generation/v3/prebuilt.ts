// Generator v3: Speed-, Konditions- und Mobility-Tage je Wochen-Block (Spec 5.4)
// über die v2-Builder, dazu Deload für diese Sessions (Spec 5.5). Pure.
// Speed und Kondition wählen über Punktwert + Rotation (scoreOrder), Mobility
// behält ihre Fensterrotation, mit eigenem Offset für A und B.
import type { WeekLayout } from '../week-layout'
import type { V2Exercise } from '../v2/pool'
import { buildSpeedSession, SPRINT_DISTANCE_M, type MainSprintType, type PlannedSessionLike } from '../v2/build-speed-session'
import { buildConditioningSession, buildMobilitySession } from '../v2/build-simple-sessions'
import type { ConditioningFormat, ConditioningWeights } from '../v2/conditioning-format'
import { deloadSets } from '../v2/dosing'
import { allocateQuota, spreadQuota } from './quota'
import { SCORE, seedRank } from './score'
import type { Slot, WeekBlock } from './types'

/** Punktwert ohne Lastklasse: Sport-Präferenz und (bei v3-Übungen) Level-Nähe. */
function prebuiltScore(ex: V2Exercise & { user_level?: number | null }): number {
  let score = ex.preferred ? SCORE.preferred : 0
  const level = ex.user_level
  if (level != null && ex.min_level <= level && ex.min_level >= (level * 2) / 3) score += SCORE.levelNear
  return score
}

/** Reihenfolge für die order-Hooks der v2-Builder: Punktwert absteigend,
 *  Gleichstand über seedRank (Rotation je Nutzer, Plan und Slot), dann Slug. */
export function scoreOrder(seed: { userId: string; planCount: number; slotKey: string }): (pool: V2Exercise[]) => V2Exercise[] {
  return (pool) => pool
    .map((ex) => ({ ex, score: prebuiltScore(ex), rank: seedRank(seed.userId, seed.planCount, seed.slotKey, ex.slug) }))
    .sort((a, b) => b.score - a.score || a.rank - b.rank || (a.ex.slug < b.ex.slug ? -1 : a.ex.slug > b.ex.slug ? 1 : 0))
    .map((r) => r.ex)
}

/** Prioritäten 0–3 → Gewichte für pickFinisherFormat (× 10, fehlend 0). */
export function conditioningWeightsFromPriorities(w: Record<string, number>): ConditioningWeights {
  return { extensive: (w.extensive ?? 0) * 10, intensive: (w.intensive ?? 0) * 10, rounds: (w.rounds ?? 0) * 10 }
}

/** Schlüssel je Tag für Speed- (sprint_type) bzw. Konditions-Tage (conditioning_format):
 *  ein Slot je Tag in A und B, Kontingent über allocateQuota, Verteilung über spreadQuota. */
export function prebuiltKeysByDay(
  layout: WeekLayout,
  sessionType: 'speed' | 'conditioning',
  weights: Record<string, number>,
): Record<WeekBlock, Map<number, string>> {
  const days = layout.placement.days.filter((d) => d.session_type === sessionType).map((d) => d.day_of_week)
  const slots: Slot[] = (['A', 'B'] as const).flatMap((weekBlock) => days.map((dayOfWeek) => ({
    key: `${weekBlock}:${dayOfWeek}:${sessionType}:0`,
    role: sessionType === 'speed' ? 'sprint' as const : 'kondition' as const,
    dimension: sessionType === 'speed' ? 'sprint_type' as const : 'conditioning_format' as const,
    weekBlock, dayOfWeek, blockType: sessionType, index: 0,
  })))
  const assigned = spreadQuota(slots, allocateQuota(weights, slots.length), weights)
  const out: Record<WeekBlock, Map<number, string>> = { A: new Map(), B: new Map() }
  for (const s of slots) {
    const key = assigned.get(s.key)
    if (key) out[s.weekBlock].set(s.dayOfWeek, key)
  }
  return out
}

export type PrebuiltBlockInput = {
  layout: WeekLayout
  weekBlock: WeekBlock
  /** Outdoor-Pool der Speed-Session (wie prepare-v2 speedExercises). */
  speedExercises: V2Exercise[]
  /** Gefilterter Katalog je Tag (wie prepare-v2 exercisesForDay). */
  exercisesForDay: (dayOfWeek: number) => V2Exercise[]
  /** Rahmen-Übungen über Höchstlevel (wie prepare-v2 frameExtrasForDay). */
  frameExtrasForDay: (dayOfWeek: number) => V2Exercise[]
  /** Loaded-Mobility mit Gewichts-Equipment (buildMobilitySession weightedSlugs). */
  weightedSlugs: Set<string>
  levels: { sprints: number; cod: number }
  allowMaxVelocity: boolean
  /** Outdoor-Umgebung der Speed-Session. */
  environmentId?: string
  sportGroup?: string
  /** easy_jog als Lauf-Anker, null ohne Outdoor (wie prepare-v2 runAnchor). */
  runAnchorForDay: (dayOfWeek: number) => V2Exercise | null
  /** Hauptsprint-Typ je Speed-Tag (prebuiltKeysByDay aus sprint_type). */
  sprintTypeByDay: Map<number, string>
  /** Format je Konditions-Tag (prebuiltKeysByDay aus conditioning_format). */
  formatByDay: Map<number, ConditioningFormat>
  seed: { userId: string; planCount: number }
}

const isMainSprintType = (k: string | undefined): k is MainSprintType => k !== undefined && k in SPRINT_DISTANCE_M

/** Speed-, Mobility- und Konditions-Sessions eines Wochen-Blocks, Struktur wie v2. */
export function buildPrebuiltForBlock(input: PrebuiltBlockInput): { sessions: PlannedSessionLike[]; notes: string[] } {
  const { layout, weekBlock, seed } = input
  const sessions: PlannedSessionLike[] = []
  const notes: string[] = []
  let orderIndex = 0
  const orderFor = (dow: number, kind: 'speed' | 'conditioning') =>
    scoreOrder({ userId: seed.userId, planCount: seed.planCount, slotKey: `${weekBlock}:${dow}:${kind}` })

  for (const day of layout.placement.days) {
    const dow = day.day_of_week
    if (day.session_type === 'speed') {
      const key = input.sprintTypeByDay.get(dow)
      const mainSprintType = isMainSprintType(key) ? key : undefined
      if (mainSprintType && !input.speedExercises.some((e) =>
        e.sprint_type === mainSprintType && (input.allowMaxVelocity || e.sprint_type !== 'max_velocity'))) {
        notes.push(`${weekBlock} Tag ${dow}: Sprint-Typ ${mainSprintType} ohne Kandidaten — Hauptsprint aus dem vollen Pool`)
      }
      const r = buildSpeedSession({
        day, exercises: input.speedExercises, levels: input.levels,
        allowMaxVelocity: input.allowMaxVelocity, orderIndex: orderIndex++,
        environmentId: input.environmentId, sportGroup: input.sportGroup,
        order: orderFor(dow, 'speed'), mainSprintType,
      })
      if (r) { sessions.push(r.session); notes.push(...r.notes.map((n) => `${weekBlock} Tag ${dow}: ${n}`)) }
      else notes.push(`${weekBlock} Speed-Session Tag ${dow}: Pool leer — Session entfällt`)
    } else if (day.session_type === 'mobility') {
      // Fensterrotation wie v2; A und B bekommen verschiedene Offsets.
      const r = buildMobilitySession({
        day, exercises: input.exercisesForDay(dow), orderIndex: orderIndex++,
        planCount: seed.planCount * 2 + (weekBlock === 'B' ? 1 : 0),
        frameExercises: input.frameExtrasForDay(dow),
        weightedSlugs: input.weightedSlugs,
      })
      if (r) sessions.push(r.session)
      else notes.push(`${weekBlock} Mobility-Session Tag ${dow}: Pool zu klein — Session entfällt`)
    } else if (day.session_type === 'conditioning') {
      const r = buildConditioningSession({
        day, exercises: input.exercisesForDay(dow), orderIndex: orderIndex++,
        format: input.formatByDay.get(dow), planCount: seed.planCount,
        sportGroup: input.sportGroup, runAnchor: input.runAnchorForDay(dow),
        order: orderFor(dow, 'conditioning'),
      })
      if (r) { sessions.push(r.session); notes.push(...r.notes.map((n) => `${weekBlock} Tag ${dow}: ${n}`)) }
      else notes.push(`${weekBlock} Conditioning-Session Tag ${dow}: Pool zu klein — Session entfällt`)
    }
  }
  return { sessions, notes }
}

const FRAME_BLOCKS = new Set(['warmup', 'cooldown'])

/** Deload (Spec 5.5) für Prebuilt-Sessions: deloadSets auf alle Blöcke außer
 *  Warm-up/Cool-down, auf Sätze und (falls gesetzt) Runden. Strecke, Sekunden
 *  und Pausen bleiben. Ohne Mutation.
 *  (Prebuilt-Zeilen tragen kein resolved_dosing — die v2-Builder dosieren selbst.) */
export function deloadPrebuilt(session: PlannedSessionLike): PlannedSessionLike {
  return {
    ...session,
    blocks: session.blocks.map((b) => FRAME_BLOCKS.has(b.block_type)
      ? { ...b, exercises: b.exercises.map((e) => ({ ...e })) }
      : { ...b, exercises: b.exercises.map((e) => ({
        ...e,
        target_sets: deloadSets(e.target_sets),
        // Konditions-Zeilen tragen ihr Volumen in den Runden (sets = 1).
        ...(e.target_rounds != null && e.target_rounds > 0 ? { target_rounds: deloadSets(e.target_rounds) } : {}),
      })) }),
  }
}
