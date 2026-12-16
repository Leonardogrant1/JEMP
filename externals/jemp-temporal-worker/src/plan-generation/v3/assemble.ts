// Generator v3: die 4 Wochen zusammensetzen (Spec §3.5, 5.5). Pure.
// Woche 1 und 2 aus Block A, Woche 3 aus Block B, Woche 4 = Woche 3 im Modus
// deload. Aus Auswahl, Rahmen und Prebuilt entstehen Sessions in der Struktur
// von runSessionV2; die Nachbearbeitung läuft in derselben Reihenfolge.
import type { FinalWorkout, PlacedDay, WeekLayout } from '../week-layout'
import { SPRINT_DISTANCE_M, type MainSprintType, type PlannedSessionLike } from '../v2/build-speed-session'
import { buildConditioningFinisherBlock } from '../v2/build-simple-sessions'
import { applyDosingRules, type DosingContext } from '../v2/apply-dosing'
import { deloadSets, type DosingMode } from '../v2/dosing'
import { capWarmupHolds, type MobilityMeta } from '../v2/frame-mobility'
import { applyLoads, deloadLoad, type LoadContext, type LoadSnapshot } from '../v2/load'
import {
  capLightOnlyIntensity, dosingModeFor, enforceBodyweightLoads, enforceMeasurementTypes,
  flagAmrapExercises, zeroWarmupCooldownRest,
} from '../v2/run-session-v2'
import { trainingSessionDescription, trainingSessionTitle } from '../v2/session-title'
import { deloadPrebuilt } from './prebuilt'
import { blocksForWeekBlock } from './slots'
import type { Selection, WeekBlock } from './types'

export type WeekIndex = 1 | 2 | 3 | 4

export type AssembleContext = {
  dosing: DosingContext
  loads: LoadContext
  measurementBySlug: Record<string, string>
  bodyweightOnlySlugs: Set<string>
  /** Übungen mit Langhantel, Kurzhantel, Kettlebell oder Landmine: im
   *  Power-Block (plyo) mit kg-Vorgabe über resolvePowerLoad (Spec §5.6). */
  powerLoadSlugs?: Set<string>
  lightOnlySlugs: Set<string>
  mobilityMeta: MobilityMeta
  finisherPool: string[]
  finisherFormat: 'intensive' | 'rounds'
  planCount: number
}

export type FrameSelections = { warmup: Selection[]; cooldown: Selection[] }

export type AssembleInput = {
  layout: WeekLayout
  selections: Selection[]
  /** Rahmen je Trainingstag und Wochen-Block, Schlüssel `frameKey(weekBlock, dow)`. */
  frames: Map<string, FrameSelections>
  prebuilt: Record<WeekBlock, PlannedSessionLike[]>
  ctx: AssembleContext
}

export type AssembledSession = PlannedSessionLike & { week_index: WeekIndex }

export const frameKey = (weekBlock: WeekBlock, dayOfWeek: number): string => `${weekBlock}:${dayOfWeek}`

/** Woche 4 ist Deload (Spec 5.5), sonst wie v2 (Spielwoche/Kompakt = reduced). */
export function dosingModeForWeek(day: PlacedDay, weekIndex: WeekIndex): DosingMode {
  return weekIndex === 4 ? 'deload' : dosingModeFor(day)
}

/** Integrierter Sprint-Block (wie die v2-Prompt-Vorgabe „3–5 Antritte, volle Pausen"). */
const SPRINT_BLOCK_SETS = 4
const SPRINT_BLOCK_SETS_MAINTENANCE = 3
const SPRINT_BLOCK_REST_SECONDS = 150
const SPRINT_DEFAULT_DISTANCE_M = 20
/** Distanz-Übungen in regel-dosierten Blöcken: applyDosingRules überspringt sie. */
const DISTANCE_DEFAULT = { sets: 2, meters: 20, rest: 60 }
/** save-plan nimmt 90, wenn nichts gesetzt ist — dasselbe hier explizit. */
const PAUSE_BETWEEN_SETS = 90

const FRAME_BLOCKS = new Set(['warmup', 'cooldown'])

type Row = PlannedSessionLike['blocks'][number]['exercises'][number] & {
  selection_reason: string
  slot_key: string
  assigned_pattern: string | null
  pattern_emphasis: string | null
  is_amrap?: boolean
  resolved_load?: LoadSnapshot
}
type Block = Omit<PlannedSessionLike['blocks'][number], 'exercises'> & { emphasis?: string; exercises: Row[] }

/** Kategorie je Block (save-plan löst den Slug auf). Rahmen/Sprint/Kondition wie
 *  die v2-Builder; Kraft, Core, Accessory, Kür auf strength. */
function categoryFor(blockType: string, variant: string | null): string {
  if (blockType === 'warmup' || blockType === 'cooldown') return 'mobility'
  if (blockType === 'sprint') return 'sprints'
  if (blockType === 'plyo') return variant === 'upper' ? 'upper_body_plyometrics' : 'lower_body_plyometrics'
  if (blockType === 'conditioning') return 'lower_body_plyometrics'
  return 'strength'
}

function rowFor(sel: Selection, order: number, measurement: string | undefined): Row {
  const slot = sel.slot
  const distance = measurement === 'distance'
  const light = slot.emphasis === 'light'
  return {
    exercise_slug: sel.exercise!.slug, order_index: order, notes: '',
    target_sets: distance ? DISTANCE_DEFAULT.sets : 1,
    target_reps_min: -1, target_reps_max: -1, target_duration_seconds: -1,
    target_distance_meters: distance ? DISTANCE_DEFAULT.meters : -1,
    target_rest_seconds: distance ? DISTANCE_DEFAULT.rest : 0,
    target_load_type: 'bodyweight', target_load_value: -1,
    // Der leichte Slot bleibt über Begründung und slot_key erkennbar.
    selection_reason: light ? `${sel.reason} · leichte Ergänzung` : sel.reason,
    slot_key: slot.key,
    // Der leichte Slot zählt als Ergänzung: ohne Muster und Gewichtung dosiert
    // applyDosingRules ihn als light. 'light' selbst verbietet der DB-Check
    // (pattern_emphasis nur heavy|normal).
    assigned_pattern: light ? null : slot.pattern ?? null,
    pattern_emphasis: light ? null : slot.emphasis ?? null,
  }
}

function sprintRow(sel: Selection, day: PlacedDay): Row {
  const type = sel.exercise!.sprint_type
  const meters = type && type in SPRINT_DISTANCE_M ? SPRINT_DISTANCE_M[type as MainSprintType] : SPRINT_DEFAULT_DISTANCE_M
  return {
    ...rowFor(sel, 0, 'distance'),
    target_sets: day.dose === 'maintenance' ? SPRINT_BLOCK_SETS_MAINTENANCE : SPRINT_BLOCK_SETS,
    target_distance_meters: meters,
    target_rest_seconds: SPRINT_BLOCK_REST_SECONDS,
  }
}

function buildTrainingSession(args: {
  workout: FinalWorkout
  day: PlacedDay
  weekBlock: WeekBlock
  weekIndex: WeekIndex
  selections: Selection[]
  frame: FrameSelections
  orderIndex: number
  ctx: AssembleContext
  notes: string[]
}): AssembledSession {
  const { workout, day, weekBlock, weekIndex, frame, ctx, notes } = args
  const dow = day.day_of_week
  const deload = weekIndex === 4
  const daySelections = args.selections.filter((s) => s.slot.weekBlock === weekBlock && s.slot.dayOfWeek === dow && s.exercise)
  const rowsOf = (sels: Selection[]): Row[] => sels.map((s, i) => rowFor(s, i, ctx.measurementBySlug[s.exercise!.slug]))
  const sprints = daySelections.filter((s) => s.slot.blockType === 'sprint').sort((a, b) => a.slot.index - b.slot.index)

  const blocks: Block[] = []
  const dropped: Array<{ block_type: string; reason: 'time' | 'coverage' }> = [...workout.dropped]
  const pushBlock = (block_type: string, variant: string | null, emphasis: string | undefined, exercises: Row[]) =>
    blocks.push({
      block_type, order_index: blocks.length, focused_category_slug: categoryFor(block_type, variant),
      ...(emphasis ? { emphasis } : {}), exercises,
    })
  const pushSprint = () => {
    if (!day.carries_sprint_block) return
    if (sprints.length === 0) {
      dropped.push({ block_type: 'sprint', reason: 'coverage' })
      notes.push(`Block ${weekBlock} Tag ${dow}: Sprint-Block ohne Übung — entfällt`)
      return
    }
    pushBlock('sprint', null, undefined, sprints.map((s, i) => ({ ...sprintRow(s, day), order_index: i })))
  }

  // Sprint direkt nach dem Warm-up (wie v2 expectedBlocks); ohne Warm-up vorn.
  if (!workout.blocks.some((b) => b.block_type === 'warmup')) pushSprint()
  for (const planned of workout.blocks) {
    const bt = planned.block_type
    if (bt === 'warmup' || bt === 'cooldown') {
      // Rahmen wird nie gedroppt.
      pushBlock(bt, planned.variant ?? null, planned.emphasis, rowsOf(bt === 'warmup' ? frame.warmup.filter((s) => s.exercise) : frame.cooldown.filter((s) => s.exercise)))
      if (bt === 'warmup') pushSprint()
      continue
    }
    const sels = daySelections.filter((s) => s.slot.blockType === bt).sort((a, b) => a.slot.index - b.slot.index)
    if (sels.length === 0) {
      dropped.push({ block_type: bt, reason: 'coverage' })
      notes.push(`Block ${weekBlock} Tag ${dow}: Block ${bt} ohne Übung — entfällt (coverage)`)
      continue
    }
    pushBlock(bt, planned.variant ?? null, planned.emphasis, rowsOf(sels))
  }

  // Nachbearbeitung in der Reihenfolge von runSessionV2.
  zeroWarmupCooldownRest(blocks)
  enforceMeasurementTypes(blocks, ctx.measurementBySlug)
  enforceBodyweightLoads(blocks, ctx.bodyweightOnlySlugs)
  // Woche 4 setzt auf der Dosierung von Woche 3 auf: lief Woche 3 reduced
  // (Spielwoche/Kompakt), bleibt die Stufe gesenkt und nur die Sätze sinken —
  // Wdh., Sekunden und Pausen gleich (Spec 5.5). Der Snapshot trägt das als
  // reduced_base, damit die Dosierungs-Route beim Öffnen dieselbe Stufe nimmt.
  applyDosingRules(blocks, ctx.dosing, dosingModeForWeek(day, weekIndex), { reducedBase: deload && dosingModeFor(day) === 'reduced' })
  applyLoads(blocks, ctx.loads, { powerSlugs: ctx.powerLoadSlugs })
  if (deload) {
    for (const b of blocks) {
      // Nicht regel-dosierte Zeilen (Sprint, Distanz-Übungen) dosiert der Code:
      // Deload-Sätze direkt aus dem Woche-3-Wert. Rahmen bleibt.
      if (!FRAME_BLOCKS.has(b.block_type)) {
        for (const e of b.exercises) if (!(e as { resolved_dosing?: unknown }).resolved_dosing) e.target_sets = deloadSets(e.target_sets)
      }
      // Last 10 % unter Woche 3: dieselbe Auflösung wie dort, dann deloadLoad.
      for (const e of b.exercises) {
        if (e.resolved_load?.type !== 'kg') continue
        const snap = deloadLoad(e.resolved_load)
        e.resolved_load = snap
        e.target_load_type = snap.type
        e.target_load_value = snap.value
      }
    }
  }
  capWarmupHolds(blocks, ctx.mobilityMeta)
  flagAmrapExercises(blocks)
  // Ruling (Review T14): im Deload kein Satz bis zum Versagen — AMRAP aus.
  if (deload) for (const b of blocks) for (const e of b.exercises) if (e.is_amrap) e.is_amrap = false
  capLightOnlyIntensity(blocks, ctx.lightOnlySlugs)

  let hasFinisher = false
  if (day.carries_conditioning_finisher) {
    const cooldownIdx = blocks.findIndex((b) => b.block_type === 'cooldown')
    const insertAt = cooldownIdx === -1 ? blocks.length : cooldownIdx
    // A und B rotieren verschieden (wie die Mobility-Fenster im Prebuilt).
    const finisher = buildConditioningFinisherBlock(
      ctx.finisherPool, insertAt, ctx.finisherFormat, ctx.planCount * 2 + (weekBlock === 'B' ? 1 : 0))
    if (finisher) {
      hasFinisher = true
      const exercises: Row[] = finisher.exercises.map((e: Row, i: number) => ({
        ...e,
        // Konditions-Zeilen tragen ihr Volumen in den Runden (wie deloadPrebuilt).
        ...(deload && e.target_rounds != null && e.target_rounds > 0 ? { target_rounds: deloadSets(e.target_rounds) } : {}),
        selection_reason: `Finisher ${ctx.finisherFormat}`,
        slot_key: `${weekBlock}:${dow}:conditioning:${i}`,
        assigned_pattern: null,
        pattern_emphasis: null,
      }))
      blocks.splice(insertAt, 0, { ...finisher, exercises })
      blocks.forEach((b, i) => { b.order_index = i })
    } else {
      notes.push(`Block ${weekBlock} Tag ${dow}: Finisher-Pool zu klein — Finisher entfällt`)
    }
  }

  return {
    name: trainingSessionTitle(workout.blocks, day),
    description: trainingSessionDescription(workout.blocks, { conditioning: hasFinisher }),
    mode_slug: day.dose === 'maintenance' ? 'reduced' : 'full',
    estimated_duration_minutes: workout.estimated_minutes,
    day_of_week: dow,
    order_index: args.orderIndex,
    session_type: 'training',
    pause_between_sets: PAUSE_BETWEEN_SETS,
    blocks,
    dropped_blocks: dropped.length > 0 ? dropped : undefined,
    week_index: weekIndex,
  }
}

/** Alle Sessions der 4 Wochen (Training + Prebuilt), je Woche nach Tag sortiert.
 *  Mutiert keine Eingabe: jede Woche besteht aus eigenen Objekten. */
export function assemblePlan(input: AssembleInput): { sessions: AssembledSession[]; notes: string[] } {
  const { layout, ctx } = input
  const notes: string[] = []
  const trainingDays = layout.placement.days
    .filter((d) => d.session_type === 'training')
    .sort((a, b) => a.day_of_week - b.day_of_week)

  const trainingWeek = (weekBlock: WeekBlock, weekIndex: WeekIndex): AssembledSession[] => {
    const out: AssembledSession[] = []
    // Woche 4 wiederholt die B-Auswahl von Woche 3: Notes je Wochen-Block nur einmal.
    const weekNotes = weekIndex === 4 ? [] : notes
    trainingDays.forEach((day, orderIndex) => {
      const found = layout.workouts.find((w) => w.day_of_week === day.day_of_week)
      // B: Unterkörper-Muster wie in den Slots getauscht (Unterzeile nennt das Muster).
      const workout = found && { ...found, blocks: blocksForWeekBlock(layout, day.day_of_week, weekBlock) }
      if (!workout) {
        weekNotes.push(`Block ${weekBlock} Tag ${day.day_of_week}: kein Blockplan — Session entfällt`)
        return
      }
      out.push(buildTrainingSession({
        workout, day, weekBlock, weekIndex, selections: input.selections,
        frame: input.frames.get(frameKey(weekBlock, day.day_of_week)) ?? { warmup: [], cooldown: [] },
        orderIndex, ctx, notes: weekNotes,
      }))
    })
    return out
  }
  const prebuiltWeek = (sessions: PlannedSessionLike[], weekIndex: WeekIndex): AssembledSession[] =>
    sessions.map((s) => ({ ...structuredClone(weekIndex === 4 ? deloadPrebuilt(s) : s), week_index: weekIndex }))

  const week1 = trainingWeek('A', 1)
  const week2 = week1.map((s) => ({ ...structuredClone(s), week_index: 2 as const }))
  // Woche 4 entsteht aus denselben B-Selektionen wie Woche 3, aber als eigene
  // Objekte und im Modus deload (Dosierung, Last, Sprint, Finisher-Runden).
  const weeks: AssembledSession[][] = [
    [...week1, ...prebuiltWeek(input.prebuilt.A, 1)],
    [...week2, ...prebuiltWeek(input.prebuilt.A, 2)],
    [...trainingWeek('B', 3), ...prebuiltWeek(input.prebuilt.B, 3)],
    [...trainingWeek('B', 4), ...prebuiltWeek(input.prebuilt.B, 4)],
  ]
  const sessions = weeks.flatMap((w) => [...w].sort((a, b) => a.day_of_week - b.day_of_week))
  return { sessions, notes }
}
