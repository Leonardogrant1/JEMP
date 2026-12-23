// Generator v3: die 4 Wochen zusammensetzen (Spec §3.5, 5.5). Pure.
// Woche 1 und 2 aus Block A, Woche 3 aus Block B, Woche 4 = Woche 3 im Modus
// deload. Aus Auswahl, Rahmen und Prebuilt entstehen Sessions in der Struktur
// von runSessionV2; die Nachbearbeitung läuft in derselben Reihenfolge.
import type { FinalWorkout, PlacedDay, WeekLayout } from '../week-layout'
import { SPRINT_DISTANCE_M, type MainSprintType, type PlannedSessionLike } from '../v2/build-speed-session'
import { buildConditioningFinisherBlock } from '../v2/build-simple-sessions'
import { applyDeloadSets, applyDosingRules, withExtraSets, type DosingContext, type DosingSnapshot } from '../v2/apply-dosing'
import { deloadSets, type DosingMode } from '../v2/dosing'
import { capWarmupHolds, type MobilityMeta } from '../v2/frame-mobility'
import { applyLoads, deloadLoad, type LoadContext, type LoadSnapshot } from '../v2/load'
import {
  capLightOnlyIntensity, dosingModeFor, enforceBodyweightLoads, enforceMeasurementTypes,
  flagAmrapExercises, zeroWarmupCooldownRest,
} from '../v2/run-session-v2'
import { MATCH_PREP_DESCRIPTION, trainingSessionDescription, trainingSessionTitle } from '../v2/session-title'
import { WARMUP_LADDER_DOSE, powerKind } from './candidates'
import { sessionMinutes } from './duration'
import type { DayFill } from './fill'
import { deloadPrebuilt } from './prebuilt'
import { blocksForWeekBlock } from './slots'
import type { Selection, WeekBlock } from './types'

/** Reihenfolge im Plyo-Block (18.12.): Max-Sprung, schnelle Füße, Schwung/Wurf zuletzt. */
const PLYO_ORDER: Record<string, number> = { max_jump: 0, quick_feet: 1, swing: 2 }
const plyoRank = (s: Selection): number => (s.exercise ? PLYO_ORDER[powerKind(s.exercise) ?? 'quick_feet'] : 1)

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
  /** Finisher-Pool je Tag für Finisher, die das Auffüllen ergänzt (sonst finisherPool). */
  finisherPoolForDay?: (dow: number) => string[]
  finisherFormat: 'intensive' | 'rounds'
  /** Familie je Slug (dayFamily): Finisher-Stationen ohne Familie, die am Tag schon steht (23.12.). */
  familyBySlug?: Record<string, string>
  planCount: number
  /** Übungen pro Seite (Zeitschätzung: Arbeit × 2). */
  perSideSlugs?: Set<string>
  /** Leiter-Drills (Warm-up-Dosis 1 × 2 Längen, Zeitschätzung je Länge). */
  footworkSlugs?: Set<string>
  /** Einsteiger (Kraft-Level < 30, 18.12.): Hauptübungen 3 × 8–10 (Rolle beginner), ohne Zusatzsätze. */
  beginner?: boolean
}

export type FrameSelections = { warmup: Selection[]; cooldown: Selection[] }

export type AssembleInput = {
  layout: WeekLayout
  selections: Selection[]
  /** Rahmen je Trainingstag und Wochen-Block, Schlüssel `frameKey(weekBlock, dow)`. */
  frames: Map<string, FrameSelections>
  prebuilt: Record<WeekBlock, PlannedSessionLike[]>
  ctx: AssembleContext
  /** Auffüllen je Trainingstag und Wochen-Block, Schlüssel `frameKey(weekBlock, dow)`. */
  fills?: Map<string, DayFill>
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
const STRENGTH_BLOCKS = new Set(['lower_strength', 'upper_strength'])

/** Reihenfolge, in der ergänzte Blöcke in den Tag einsortiert werden. */
const BLOCK_ORDER = ['warmup', 'plyo', 'lower_strength', 'upper_strength', 'core', 'accessory', 'optional', 'cooldown']

type LayoutBlock = FinalWorkout['blocks'][number]

/** Ergänzte Blöcke vor dem ersten Block einsortieren, der in BLOCK_ORDER später kommt. */
export function withAddedBlocks(blocks: LayoutBlock[], added: Array<{ block_type: string; variant: string | null }>): LayoutBlock[] {
  const out = [...blocks]
  for (const a of added) {
    if (out.some((b) => b.block_type === a.block_type)) continue
    const rank = BLOCK_ORDER.indexOf(a.block_type)
    const at = out.findIndex((b) => BLOCK_ORDER.indexOf(b.block_type) > rank)
    const block = { block_type: a.block_type, ...(a.variant ? { variant: a.variant } : {}) } as LayoutBlock
    out.splice(at === -1 ? out.length : at, 0, block)
  }
  return out
}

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
    selection_reason: [sel.reason, light ? 'leichte Ergänzung' : null, slot.mini ? 'Mini-Plyo' : null]
      .filter(Boolean).join(' · '),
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

/** Zusatzsätze (Auffüllen) auf die Hauptübungen der Kraftblöcke (schwer max. 5,
 *  normal max. 4) und seit 18.12. auf Core und Accessory (max. 4) — lieber Sätze
 *  als neue Übungen. Der Schnappschuss trägt sie als extra_sets, damit die
 *  Neu-Auflösung beim Öffnen sie wieder auflegt (withExtraSets). */
const SET_BONUS_BLOCKS = new Set(['core', 'accessory'])
function addExtraSets(blocks: Block[], bonus: number, exercises: DosingContext['exercises']): void {
  for (const b of blocks) {
    const strength = STRENGTH_BLOCKS.has(b.block_type)
    if (!strength && !SET_BONUS_BLOCKS.has(b.block_type)) continue
    for (const e of b.exercises) {
      const snap = (e as { resolved_dosing?: DosingSnapshot }).resolved_dosing
      // Kraft: nur Hauptübungen; Einsteiger (Rolle beginner) bleiben bei 3 Sätzen.
      if (!snap || (strength && snap.role !== 'heavy' && snap.role !== 'normal')) continue
      const sets = withExtraSets(snap.sets, snap.role, bonus, exercises[e.exercise_slug]?.dosing_override?.max_sets)
      if (sets === snap.sets) continue
      e.target_sets = sets
      ;(e as { resolved_dosing?: DosingSnapshot }).resolved_dosing = { ...snap, sets, extra_sets: sets - snap.sets }
    }
  }
}

/** Leiter im Warm-up: je Drill 2 Leiterlängen (18.12.). Ohne Schnappschuss — die
 *  Warm-up-Regel (8–10 Wdh.) passt nicht auf Leiterlängen. */
/** Kraftübungen des Tages ohne Zusatzlast (Lastklasse 1, nach Wdh. gemessen) — sie
 *  bekommen die Dosierung der Rolle beginner statt 3–5 bzw. 5–8 (20.12.). Ausgenommen:
 *  heavy_ok (Maximalkraft auch ohne Gewicht, z. B. Nordic) und schwere vertikale
 *  Muster (Klimmzug, Dips, Pike — Intensität ≥ 5; Chair Dip oder Band-Varianten nicht). */
const VERTICAL_PATTERNS = new Set(['pull_vertical', 'push_vertical'])
const HARD_BODYWEIGHT_INTENSITY = 5
export function bodyweightMainSlugs(sels: Selection[], measurementBySlug: Record<string, string | undefined>): Set<string> {
  const out = new Set<string>()
  for (const s of sels) {
    const e = s.exercise
    if (!e || !STRENGTH_BLOCKS.has(s.slot.blockType) || e.load_class !== 1 || e.heavy_ok) continue
    if (VERTICAL_PATTERNS.has(e.strength_pattern ?? '') && (e.intensity_score ?? 0) >= HARD_BODYWEIGHT_INTENSITY) continue
    const m = measurementBySlug[e.slug]
    if (m === 'reps' || m === 'reps_or_duration') out.add(e.slug)
  }
  return out
}

function doseWarmupLadder(blocks: Block[], footworkSlugs: Set<string> | undefined): void {
  if (!footworkSlugs) return
  for (const b of blocks) {
    if (b.block_type !== 'warmup') continue
    for (const e of b.exercises) {
      if (!footworkSlugs.has(e.exercise_slug)) continue
      e.target_sets = WARMUP_LADDER_DOSE.sets
      e.target_reps_min = WARMUP_LADDER_DOSE.lengths
      e.target_reps_max = WARMUP_LADDER_DOSE.lengths
      e.target_duration_seconds = -1
      e.target_rest_seconds = 0
      delete (e as { resolved_dosing?: DosingSnapshot }).resolved_dosing
    }
  }
}

/** Puls-Phase am Anfang des Warm-ups (18.12.): 1 × 2,5 min am Stück. Ohne
 *  Schnappschuss — die Warm-up-Regel (25 s) ist für Mobility gedacht.
 *  Abwechselnde Übungen (High Knees) tragen die Vorgabe pro Seite: die Hälfte. */
export const WARMUP_PULSE_SECONDS = 150

function doseWarmupPulse(blocks: Block[], pulseSlugs: Set<string>, perSideSlugs: Set<string>): void {
  for (const b of blocks) {
    if (b.block_type !== 'warmup') continue
    for (const e of b.exercises) {
      if (!pulseSlugs.has(e.exercise_slug)) continue
      e.target_sets = 1
      e.target_reps_min = -1
      e.target_reps_max = -1
      e.target_duration_seconds = perSideSlugs.has(e.exercise_slug) ? WARMUP_PULSE_SECONDS / 2 : WARMUP_PULSE_SECONDS
      e.target_rest_seconds = 0
      delete (e as { resolved_dosing?: DosingSnapshot }).resolved_dosing
    }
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
  fill?: DayFill
}): AssembledSession {
  const { workout, day, weekBlock, weekIndex, ctx, notes } = args
  const dow = day.day_of_week
  const deload = weekIndex === 4
  // Auffüllen dieser Woche (Woche 4 übernimmt Woche 3 vollständig). Zusatz-Plätze stehen
  // nur in den Wochen, deren Auffüllen sie nennt; Cool-down-Extras in der genannten Zahl.
  const fill = args.fill
  const fillKeys = new Set((fill?.extraSlots ?? []).map((s) => s.key))
  const removed = new Set(fill?.removedSlots ?? [])
  const keep = (s: Selection) => (!s.slot.extra || fillKeys.has(s.slot.key)) && !removed.has(s.slot.key)
  const extraCooldown = args.frame.cooldown.filter((s) => s.slot.extra).slice(0, fill?.extraCooldown ?? 0)
  const frame = {
    warmup: args.frame.warmup.filter((s) => !s.slot.extra),
    cooldown: args.frame.cooldown.filter((s) => !s.slot.extra || extraCooldown.includes(s)),
  }
  const plannedBlocks = withAddedBlocks(workout.blocks, fill?.addedBlocks ?? [])
  const daySelections = args.selections.filter((s) => s.slot.weekBlock === weekBlock && s.slot.dayOfWeek === dow && s.exercise && keep(s))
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
  if (!plannedBlocks.some((b) => b.block_type === 'warmup')) pushSprint()
  for (const planned of plannedBlocks) {
    const bt = planned.block_type
    if (bt === 'warmup' || bt === 'cooldown') {
      // Rahmen wird nie gedroppt.
      pushBlock(bt, planned.variant ?? null, planned.emphasis, rowsOf(bt === 'warmup' ? frame.warmup.filter((s) => s.exercise) : frame.cooldown.filter((s) => s.exercise)))
      if (bt === 'warmup') pushSprint()
      continue
    }
    const sels = daySelections.filter((s) => s.slot.blockType === bt)
      .sort((a, b) => (bt === 'plyo' ? plyoRank(a) - plyoRank(b) : 0) || a.slot.index - b.slot.index)
    if (sels.length === 0 && [...removed].some((k) => k.startsWith(`${weekBlock}:${dow}:${bt}:`))) {
      // Vom Auffüllen gestrichen (Zeit/Übungszahl, 18.12.): kein Lückenbefund.
      dropped.push({ block_type: bt, reason: 'time' })
      continue
    }
    // Zusatz-Block aus dem Auffüllen (z. B. Mini-Plyo) ohne Übung: entfällt still (23.12.) —
    // kein Pflicht-Block des Wochenaufbaus, also kein Lückenbefund.
    if (sels.length === 0 && !workout.blocks.some((b) => b.block_type === bt)) {
      notes.push(`Block ${weekBlock} Tag ${dow}: Zusatz-Block ${bt} ohne Übung — entfällt`)
      continue
    }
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
  applyDosingRules(blocks, ctx.dosing, dosingModeForWeek(day, weekIndex), {
    reducedBase: deload && dosingModeFor(day) === 'reduced', beginner: ctx.beginner,
    bodyweightSlugs: bodyweightMainSlugs(daySelections, ctx.measurementBySlug),
  })
  if (fill && fill.setBonus > 0) addExtraSets(blocks, fill.setBonus, ctx.dosing.exercises)
  // Deload (18.12.): Sätze von Woche 3 (mit Zusatzsätzen) halbiert, aufgerundet, min. 1.
  if (deload) applyDeloadSets(blocks)
  doseWarmupLadder(blocks, ctx.footworkSlugs)
  doseWarmupPulse(blocks, new Set(frame.warmup.filter((s) => s.slot.role === 'puls' && s.exercise).map((s) => s.exercise!.slug)), ctx.perSideSlugs ?? new Set())
  applyLoads(blocks, ctx.loads, { powerSlugs: ctx.powerLoadSlugs })
  if (deload) {
    for (const b of blocks) {
      // Nicht regel-dosierte Zeilen (Sprint, Distanz-Übungen) dosiert der Code:
      // Woche-3-Wert halbiert. Rahmen bleibt.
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
  const fillFinisher = !day.carries_conditioning_finisher && fill?.finisher === true
  if (day.carries_conditioning_finisher || fillFinisher) {
    const cooldownIdx = blocks.findIndex((b) => b.block_type === 'cooldown')
    const insertAt = cooldownIdx === -1 ? blocks.length : cooldownIdx
    const pool = fillFinisher ? (ctx.finisherPoolForDay?.(dow) ?? ctx.finisherPool) : ctx.finisherPool
    // A und B rotieren verschieden (wie die Mobility-Fenster im Prebuilt).
    const offset = ctx.planCount * 2 + (weekBlock === 'B' ? 1 : 0)
    let finisher = buildConditioningFinisherBlock(pool, insertAt, ctx.finisherFormat, offset)
    // Höchstens eine Übung je Familie und Tag (23.12., wie die Plan-Prüfung): steht
    // eine andere Übung derselben Familie schon am Tag, aus dem Rest des Pools neu bauen.
    const slugsByFam = new Map<string, Set<string>>()
    for (const b of blocks) for (const e of b.exercises) {
      const fam = ctx.familyBySlug?.[e.exercise_slug]
      if (fam) (slugsByFam.get(fam) ?? slugsByFam.set(fam, new Set()).get(fam)!).add(e.exercise_slug)
    }
    const clashes = (slug: string) => {
      const fam = ctx.familyBySlug?.[slug]
      return fam !== undefined && [...(slugsByFam.get(fam) ?? [])].some((other) => other !== slug)
    }
    if (finisher?.exercises.some((e: Row) => clashes(e.exercise_slug))) {
      finisher = buildConditioningFinisherBlock(pool.filter((slug) => !clashes(slug)), insertAt, ctx.finisherFormat, offset)
    }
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
    description: day.days_to_game === 1 ? MATCH_PREP_DESCRIPTION : trainingSessionDescription(workout.blocks, { conditioning: hasFinisher }),
    mode_slug: day.dose === 'maintenance' ? 'reduced' : 'full',
    // Zeitschätzung aus den dosierten Zeilen (18.12.) statt der Block-Pauschale.
    estimated_duration_minutes: sessionMinutes(blocks, { perSideSlugs: ctx.perSideSlugs ?? new Set(), footworkSlugs: ctx.footworkSlugs ?? new Set() }),
    day_of_week: dow,
    order_index: args.orderIndex,
    session_type: 'training',
    pause_between_sets: PAUSE_BETWEEN_SETS,
    blocks,
    dropped_blocks: dropped.length > 0 ? dropped : undefined,
    week_index: weekIndex,
  }
}

/** Eine Trainingseinheit allein (Zeitschätzung beim Auffüllen): Woche 1 für A,
 *  Woche 3 für B. Notes gehen verloren. */
export function assembleTrainingDay(args: {
  layout: WeekLayout
  day: PlacedDay
  weekBlock: WeekBlock
  selections: Selection[]
  frame: FrameSelections
  ctx: AssembleContext
  fill?: DayFill
  /** Standard: Woche 1 für A, Woche 3 für B. */
  weekIndex?: WeekIndex
}): AssembledSession | null {
  const found = args.layout.workouts.find((w) => w.day_of_week === args.day.day_of_week)
  if (!found) return null
  const workout = { ...found, blocks: blocksForWeekBlock(args.layout, args.day.day_of_week, args.weekBlock) }
  return buildTrainingSession({
    workout, day: args.day, weekBlock: args.weekBlock, weekIndex: args.weekIndex ?? (args.weekBlock === 'A' ? 1 : 3),
    selections: args.selections, frame: args.frame, orderIndex: 0, ctx: args.ctx, notes: [], fill: args.fill,
  })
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
        fill: input.fills?.get(frameKey(weekBlock, day.day_of_week)),
      }))
    })
    return out
  }
  // Woche 4: Deload-Dauer neu schätzen (wie die Trainingseinheiten), sofern der Kontext sie kennt.
  const meta = ctx.perSideSlugs ? { perSideSlugs: ctx.perSideSlugs, footworkSlugs: ctx.footworkSlugs ?? new Set<string>() } : null
  const deloaded = (s: PlannedSessionLike) => {
    const d = deloadPrebuilt(s)
    return meta ? { ...d, estimated_duration_minutes: sessionMinutes(d.blocks, meta) } : d
  }
  const prebuiltWeek = (sessions: PlannedSessionLike[], weekIndex: WeekIndex): AssembledSession[] =>
    sessions.map((s) => ({ ...structuredClone(weekIndex === 4 ? deloaded(s) : s), week_index: weekIndex }))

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
