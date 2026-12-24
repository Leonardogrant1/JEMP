// Generator v3: Speed-, Konditions- und Mobility-Tage je Wochen-Block (Spec 5.4)
// über die v2-Builder, dazu Deload für diese Sessions (Spec 5.5). Pure.
// Speed und Kondition wählen über Punktwert + Rotation (scoreOrder), Mobility
// behält ihre Fensterrotation, mit eigenem Offset für A und B.
import type { WeekLayout } from '../week-layout'
import type { V2Exercise } from '../v2/pool'
import { buildSpeedSession, SPRINT_DISTANCE_M, type MainSprintType, type PlannedSessionLike } from '../v2/build-speed-session'
import { buildConditioningSession, buildMobilitySession } from '../v2/build-simple-sessions'
import { dayFamily } from './family'
import type { ConditioningFormat, ConditioningWeights } from '../v2/conditioning-format'
import { deloadSets } from '../v2/dosing'
import type { DosingSnapshot } from '../v2/apply-dosing'
import { isWarmupLadder, pickLadderDrills, WARMUP_LADDER_DOSE } from './candidates'
import { allocateQuota, spreadQuota } from './quota'
import { fillConditioningSession, fillMobilitySession, fillSpeedSession, type PrebuiltFill } from './prebuilt-fill'
import { SCORE, seedRank } from './score'
import type { Slot, V3Exercise, WeekBlock } from './types'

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
  /** Leiter am Ende des Sprint-Warm-ups (Leiter-Gewicht des Sports > 0, 18.12.). */
  ladderWarmup?: boolean
  /** Auffüllen und Zeitschätzung (18.12.); fehlt = Dauer aus den v2-Buildern. */
  fill?: PrebuiltFill
}

const BUILD_UP_RUN = 'build_up_run'

/** Sprint-Session (18.12.): 2–3 Leiter-Drills am Ende des Warm-ups, nach der
 *  Mobilisation und dem Lauf-ABC, direkt vor den Steigerungsläufen. Nur Drills
 *  mit Leiter im Pool (Equipment) und passendem Level; Sportstil filtert der Pool. */
export function withLadderWarmup(session: PlannedSessionLike, pool: V2Exercise[], order: (p: V2Exercise[]) => V2Exercise[]): PlannedSessionLike {
  const warmup = session.blocks.find((b) => b.block_type === 'warmup')
  if (!warmup) return session
  const taken = new Set(session.blocks.flatMap((b) => b.exercises.map((e) => e.exercise_slug)))
  const drills = ladderDrillsFor(pool, order, taken)
  if (drills.length === 0) return session
  const rows = drills.map((e) => ({
    exercise_slug: e.slug, order_index: 0, notes: '',
    target_sets: WARMUP_LADDER_DOSE.sets, target_reps_min: WARMUP_LADDER_DOSE.lengths, target_reps_max: WARMUP_LADDER_DOSE.lengths,
    target_duration_seconds: -1, target_distance_meters: -1, target_rest_seconds: 0,
    target_load_type: 'bodyweight' as const, target_load_value: -1,
  }))
  const at = warmup.exercises.findIndex((e) => e.exercise_slug === BUILD_UP_RUN)
  const exercises = [...warmup.exercises]
  exercises.splice(at === -1 ? exercises.length : at, 0, ...rows)
  return {
    ...session,
    blocks: session.blocks.map((b) => b === warmup ? { ...b, exercises: exercises.map((e, i) => ({ ...e, order_index: i })) } : b),
  }
}

function ladderDrillsFor(pool: V2Exercise[], order: (p: V2Exercise[]) => V2Exercise[], taken: Set<string> = new Set()): V2Exercise[] {
  const cands = pool.filter((e) => {
    const v3 = e as Partial<V3Exercise>
    return isWarmupLadder({ plyo_slot: e.plyo_slot ?? null, roles: v3.roles ?? [], intensity_score: e.intensity_score })
      && !taken.has(e.slug) && (v3.user_level == null || v3.user_level >= e.min_level)
  })
  return pickLadderDrills(order(cands))
}

/** Reihenfolge je Prebuilt-Tag (Punktwert + Rotation), wie in buildPrebuiltForBlock. */
const prebuiltOrder = (seed: { userId: string; planCount: number }, weekBlock: WeekBlock, dow: number, kind: 'speed' | 'conditioning') =>
  scoreOrder({ userId: seed.userId, planCount: seed.planCount, slotKey: `${weekBlock}:${dow}:${kind}` })

/** Leiter-Drills der Sprint-Einheiten eines Wochen-Blocks, vorab (18.12.): Die
 *  Sprint-Einheit hat Vorrang, die Kraft-Tage derselben Woche sperren diese Drills. */
export function speedLadderSlugs(layout: WeekLayout, weekBlock: WeekBlock, pool: V2Exercise[], seed: { userId: string; planCount: number }): Set<string> {
  return new Set(layout.placement.days
    .filter((d) => d.session_type === 'speed')
    .flatMap((d) => ladderDrillsFor(pool, prebuiltOrder(seed, weekBlock, d.day_of_week, 'speed')).map((e) => e.slug)))
}

/** Ab 2 auf die nächste gerade Zahl abrunden (3 → 2, 5 → 4); 1 bleibt. */
const evenDown = (n: number): number => (n >= 2 ? n - (n % 2) : n)

/** COD-Block der Speed-Session (18.12.): 4–6 Durchgänge je Drill, gerade Zahl, damit
 *  beide Startrichtungen gleich oft vorkommen; 6 nur bei COD-Fokus 3. Pause 90 s. */
export function codDoseV3(codLevel: number, maintenance: boolean): { sets: number; restSeconds: number } {
  return { sets: !maintenance && codLevel >= 3 ? 6 : 4, restSeconds: 90 }
}

const isMainSprintType = (k: string | undefined): k is MainSprintType => k !== undefined && k in SPRINT_DISTANCE_M

/** Speed-, Mobility- und Konditions-Sessions eines Wochen-Blocks, Struktur wie v2. */
export function buildPrebuiltForBlock(input: PrebuiltBlockInput): { sessions: PlannedSessionLike[]; notes: string[] } {
  const { layout, weekBlock, seed } = input
  const sessions: PlannedSessionLike[] = []
  const notes: string[] = []
  let orderIndex = 0
  const orderFor = (dow: number, kind: 'speed' | 'conditioning') => prebuiltOrder(seed, weekBlock, dow, kind)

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
        // Nur echtes COD (Rolle cod): Leiter, Carioca und Shuffle sind Warm-up/Fußarbeit (18.12.).
        codFilter: (e) => (e as Partial<V3Exercise>).roles?.includes('cod') ?? true,
        codDose: ({ maintenance }) => codDoseV3(input.levels.cod, maintenance),
      })
      if (r) {
        const withLadder = input.ladderWarmup ? withLadderWarmup(r.session, input.speedExercises, orderFor(dow, 'speed')) : r.session
        sessions.push(input.fill
          ? fillSpeedSession(withLadder, { ...input.fill, day, pool: input.speedExercises as V3Exercise[], order: orderFor(dow, 'speed') })
          : withLadder)
        notes.push(...r.notes.map((n) => `${weekBlock} Tag ${dow}: ${n}`))
      } else notes.push(`${weekBlock} Speed-Session Tag ${dow}: Pool leer — Session entfällt`)
    } else if (day.session_type === 'mobility') {
      // Fensterrotation wie v2; A und B bekommen verschiedene Offsets.
      const mobilityOrder = orderIndex++
      const build = (extraMain: number) => buildMobilitySession({
        day, exercises: input.exercisesForDay(dow), orderIndex: mobilityOrder,
        planCount: seed.planCount * 2 + (weekBlock === 'B' ? 1 : 0),
        frameExercises: input.frameExtrasForDay(dow),
        weightedSlugs: input.weightedSlugs,
        extraMain,
        familyOf: dayFamily,
      })?.session ?? null
      const r = input.fill ? fillMobilitySession(build, day.minutes, input.fill.meta) : build(0)
      if (r) sessions.push(r)
      else notes.push(`${weekBlock} Mobility-Session Tag ${dow}: Pool zu klein — Session entfällt`)
    } else if (day.session_type === 'conditioning') {
      const r = buildConditioningSession({
        day, exercises: input.exercisesForDay(dow), orderIndex: orderIndex++,
        format: input.formatByDay.get(dow), planCount: seed.planCount,
        sportGroup: input.sportGroup, runAnchor: input.runAnchorForDay(dow),
        order: orderFor(dow, 'conditioning'),
        familyOf: dayFamily,
      })
      if (r) {
        sessions.push(input.fill ? fillConditioningSession(r.session, day.minutes, input.fill.meta) : r.session)
        notes.push(...r.notes.map((n) => `${weekBlock} Tag ${dow}: ${n}`))
      } else notes.push(`${weekBlock} Conditioning-Session Tag ${dow}: Pool zu klein — Session entfällt`)
    }
  }
  return { sessions, notes }
}

const FRAME_BLOCKS = new Set(['warmup', 'cooldown'])

/** Schnappschuss einer Woche-3-Zeile für Woche 4: Modus deload (bei reduced mit
 *  reduced_base), Sätze halbiert. null ohne Schnappschuss. */
function deloadSnapshot(e: PlannedSessionLike['blocks'][number]['exercises'][number]): DosingSnapshot | null {
  const snap = (e as { resolved_dosing?: DosingSnapshot }).resolved_dosing
  if (!snap) return null
  return {
    ...snap, mode: 'deload', sets: deloadSets(snap.sets),
    ...(snap.mode === 'reduced' ? { reduced_base: true as const } : {}),
  }
}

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
        // COD: gerade Zahl, damit beide Startrichtungen gleich oft vorkommen (18.12.).
        target_sets: b.block_type === 'cod' ? evenDown(deloadSets(e.target_sets)) : deloadSets(e.target_sets),
        // Regel-dosierte Zeilen (Prophylaxe/Core der Sprint-Session): Schnappschuss im
        // Modus deload, damit die Neu-Auflösung beim Öffnen ebenfalls halbiert.
        ...(deloadSnapshot(e) ? { resolved_dosing: deloadSnapshot(e) } : {}),
        // Konditions-Zeilen tragen ihr Volumen in den Runden (sets = 1).
        ...(e.target_rounds != null && e.target_rounds > 0 ? { target_rounds: deloadSets(e.target_rounds) } : {}),
      })) }),
  }
}
