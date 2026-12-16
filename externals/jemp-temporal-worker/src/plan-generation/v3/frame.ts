// Generator v3: Rahmen je Trainingstag und Wochen-Block (Spec 5.3). Pure.
// Warm-up: Mobility → Aktivierung → Mini-Dosis; Cool-down: dynamisch vorn.
// Auswahl über denselben Punktwert wie die Slots, ohne Lastklasse.
import { COMPACT_SESSION_THRESHOLD_MINUTES } from '../week-layout-constants'
import type { FinalWorkout, PlacedDay } from '../week-layout'
import { isCnsMicroDoseExercise, matchesPrepRegions, needsCnsMicroDose, RUNNING_LANE_DRILL_SLUGS, sessionPrepRegions, SPEED_FRAMING_SLUGS, STRENGTH_BLOCK_TYPES } from '../v2/pool'
import { codMicroCnsPool } from '../v2/prepare-v2'
import { exerciseFamily } from '../v2/week-variation'
import { pickBest, type ScoreContext } from './score'
import type { ExerciseRole, Selection, Slot, V3Exercise, WeekBlock } from './types'

export type FrameInput = {
  workout: FinalWorkout
  day: PlacedDay
  weekBlock: WeekBlock
  /** Gefilterter Katalog des Tages (is_live, Ort/Equipment, Verletzung, Sport-Gate). */
  pool: V3Exercise[]
  /** exerciseFamily der im A-Block gewählten Rahmen-Übungen (nur in B wirksam). */
  usedInA: Set<string>
  seed: { userId: string; planCount: number }
  /** COD-Mikro-Dosis (wie v2 codMicroCnsPool): Mini-Dosis nur aus Kategorie cod. */
  codNarrow: boolean
}

const LOWER_STRENGTH_BLOCKS = new Set(['lower_strength', 'lower_body'])
const LOWER_ACTIVATION_REGIONS = new Set(['hip', 'glute'])
const UPPER_ACTIVATION_REGIONS = new Set(['shoulder', 'upper_back'])

/** Rahmen-Rollen haben laut Spec kein Höchstlevel (v2: above_max_level im Rahmen
 *  erlaubt) — darum nicht withinRoleLevel, das ohne role_max_level max_level anwendet. */
const levelOk = (ex: V3Exercise): boolean => ex.user_level == null || ex.user_level >= ex.min_level

/** v2-Regel: Traben/Steigerungsläufe und Bahn-Drills nie im Workout-Warm-up
 *  (QA 09.10.: easy_jog im Gym-Warm-up; 27.11.: A-Skips vor Oberkörper-Zug). */
const offLane = (ex: V3Exercise): boolean => !SPEED_FRAMING_SLUGS.has(ex.slug) && !RUNNING_LANE_DRILL_SLUGS.has(ex.slug)

/** v2-Parität (exerciseMatchesBlock 'warmup'): Sprint-Drills kommen nur als
 *  CNS-Mikro-Dosis ins Workout-Warm-up — isCnsMicroDoseExercise, also ohne
 *  sprint_type und bis Intensität 4 (sprint_in_place, Int 5, bleibt draußen). */
const warmupMobilityOk = (ex: V3Exercise): boolean => ex.category_slug !== 'sprints' || isCnsMicroDoseExercise(ex)

const byRole = (pool: V3Exercise[], role: ExerciseRole): V3Exercise[] =>
  pool.filter((ex) => ex.roles.includes(role) && levelOk(ex))

/** Auf die Prep-Regionen des Tages; unter 2 Treffern bleibt der volle Pool (wie v2). */
function targeted(cands: V3Exercise[], regions: Set<string>): V3Exercise[] {
  if (regions.size === 0) return cands
  const hit = cands.filter((ex) => matchesPrepRegions(ex, regions))
  return hit.length >= 2 ? hit : cands
}

export function buildFrame(input: FrameInput): { warmup: Selection[]; cooldown: Selection[] } {
  const { workout, day, weekBlock, seed } = input
  const dow = workout.day_of_week
  const compact = day.minutes <= COMPACT_SESSION_THRESHOLD_MINUTES
  const blocks = workout.blocks
  const prepRegions = sessionPrepRegions(blocks)
  const ctx: ScoreContext = {
    // Keine Lastklasse im Rahmen: Klasse 1 gilt wie Klasse 2/3 (neutral).
    topLoadClass: 1,
    heavy: false,
    usedInA: weekBlock === 'B' ? input.usedInA : new Set(),
    lastPlanSlug: null,
    quickRegen: false,
    planeTarget: null,
  }

  // Keine Übung doppelt in der Session (v2-Prompt-Regel): ein Slug-Set für den
  // ganzen Tag — Übungen mit warmup_mobility UND cooldown stehen sonst vorn und
  // hinten. Familien nur je Rahmen-Teil gesperrt, sofern Alternativen da sind.
  const usedSlugs = new Set<string>()
  const pick = (blockType: 'warmup' | 'cooldown', index: number, role: ExerciseRole, cands: V3Exercise[], families: Set<string>): Selection | null => {
    const unused = cands.filter((ex) => !usedSlugs.has(ex.slug))
    const fresh = unused.filter((ex) => !families.has(exerciseFamily(ex.slug)))
    const options = fresh.length > 0 ? fresh : unused
    const key = `${weekBlock}:${dow}:${blockType}:${index}`
    const best = pickBest(options, ctx, { ...seed, slotKey: key })
    if (best === null) return null
    usedSlugs.add(best.exercise.slug)
    families.add(exerciseFamily(best.exercise.slug))
    const slot: Slot = { role, key, weekBlock, dayOfWeek: dow, blockType, index }
    return { slot, exercise: best.exercise, reason: best.reason, candidateCount: options.length }
  }

  // Warm-up
  const warmup: Selection[] = []
  const warmupFamilies = new Set<string>()
  const warmupPool = input.pool.filter(offLane)
  const mobility = targeted(byRole(warmupPool, 'warmup_mobility').filter(warmupMobilityOk), prepRegions)
  for (let i = 0; i < (compact ? 2 : 3); i++) {
    const sel = pick('warmup', warmup.length, 'warmup_mobility', mobility, warmupFamilies)
    if (sel) warmup.push(sel)
  }

  // Aktivierung nur an Kraft-Tagen (Spec §3 Nr. 7: vor Unter- und Oberkörper-Tagen).
  // Unterkörper-Kraft geht vor: ein Mischtag (Unter- + Oberkörper) bekommt Hüfte/Gesäß.
  // Ohne Kraftblock (Plyo-, Conditioning-Tag) keine Aktivierung.
  if (blocks.some((b) => STRENGTH_BLOCK_TYPES.has(b.block_type))) {
    const activationRegions = blocks.some((b) => LOWER_STRENGTH_BLOCKS.has(b.block_type))
      ? LOWER_ACTIVATION_REGIONS
      : UPPER_ACTIVATION_REGIONS
    const activationAll = byRole(warmupPool, 'aktivierung')
    const activationHit = activationAll.filter((ex) => (ex.regions ?? []).some((r) => activationRegions.has(r.region)))
    const activation = pick('warmup', warmup.length, 'aktivierung', activationHit.length > 0 ? activationHit : activationAll, warmupFamilies)
    if (activation) warmup.push(activation)
  }

  if (needsCnsMicroDose(blocks) && !day.suppress_micro_dose) {
    // Mini-Dosis = v2-CNS-Mikro-Dosis: dieselbe Bedingung (u. a. Intensität ≤ 4).
    const all = byRole(warmupPool, 'mini_dosis').filter(isCnsMicroDoseExercise)
    const narrowed = new Set(codMicroCnsPool(
      all.map((ex) => ex.slug),
      all.filter((ex) => ex.category_slug === 'cod').map((ex) => ex.slug),
      input.codNarrow ? 2 : 0, false, 0,
    ))
    const dose = pick('warmup', warmup.length, 'mini_dosis', all.filter((ex) => narrowed.has(ex.slug)), warmupFamilies)
    if (dose) warmup.push(dose)
  }

  // Cool-down: höchstens eine dynamische Übung, und die steht vorn (v2 enforceCooldownOrder).
  // Position 0 wählt aus allen, danach nur nicht-dynamische — so stimmt der
  // gewürfelte Slot-Schlüssel mit der Position überein, ohne Umsortieren.
  const cooldown: Selection[] = []
  const cooldownFamilies = new Set<string>()
  const cooldownPool = targeted(byRole(input.pool, 'cooldown'), prepRegions)
  const staticPool = cooldownPool.filter((ex) => ex.mobility_type !== 'dynamic')
  for (let i = 0; i < (compact ? 2 : 3); i++) {
    const sel = pick('cooldown', i, 'cooldown', i === 0 ? cooldownPool : staticPool, cooldownFamilies)
    if (!sel) break
    cooldown.push(sel)
  }

  return { warmup, cooldown }
}
