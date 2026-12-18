// Generator v3: Rahmen je Trainingstag und Wochen-Block (Spec 5.3). Pure.
// Warm-up nach Phasen (18.12.): Puls → dynamische Mobility → Aktivierung →
// schnelle Übung (Mini-Dosis oder Leiter); Cool-down: dynamisch vorn.
// Auswahl über denselben Punktwert wie die Slots, ohne Lastklasse.
import { COMPACT_SESSION_THRESHOLD_MINUTES } from '../week-layout-constants'
import type { FinalWorkout, PlacedDay } from '../week-layout'
import { isCnsMicroDoseExercise, matchesPrepRegions, needsCnsMicroDose, RUNNING_LANE_DRILL_SLUGS, sessionPrepRegions, SPEED_FRAMING_SLUGS, STRENGTH_BLOCK_TYPES } from '../v2/pool'
import { codMicroCnsPool } from '../v2/prepare-v2'
import { exerciseFamily } from '../v2/week-variation'
import { dayFamily } from './family'
import { isFootwork, isWarmupLadder, LOW_QUICK_FEET_MAX_INTENSITY, pickLadderDrills } from './candidates'
import { pickBest, scoreCandidate, seedRank, type ScoreContext } from './score'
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
  /** Leiter-Tag (18.12.): 2–3 Leiter-Drills am Ende des Warm-ups statt der
   *  Mini-Dosis. Sonst nie Leiter im Warm-up. */
  ladderDay: boolean
  /** Übungen, die der Tag schon im Hauptteil hat (z. B. Hops im Plyo-Block) — nicht
   *  noch einmal im Rahmen (18.12.). */
  daySlugs?: Set<string>
  /** Familien (dayFamily) der Übungen im Hauptteil des Tages: höchstens eine
   *  Übung je Familie und Tag, auch im Rahmen (18.12.). */
  dayFamilies?: Set<string>
  /** Zusätzliche Mobility im Cool-down (Auffüllen, 18.12.); als extra markiert. */
  extraCooldown?: number
  /** Warm-up-Übungen der anderen Tage desselben Wochen-Blocks: eine Warm-up-Übung
   *  höchstens einmal je Woche, solange es Alternativen gibt (18.12.). */
  weekUsed?: Set<string>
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

/** Mini-Dosis im Warm-up: v2-Regel (isCnsMicroDoseExercise), dazu (18.12.)
 *  Warm-up-Drills der Kategorie cod mit Rolle mini_dosis bis Intensität 4
 *  (Carioca, Lateral Shuffle — die v3-Rolle ersetzt den Legacy-Warm-up-Tag)
 *  und ruhige schnelle Füße mit Rolle mini_dosis (submaximal, Intensität ≤ 5: Pogos).
 *  Leiter nie als Mini-Dosis: die kommt nur an Leiter-Tagen (ladderDay). */
function microDoseOk(ex: V3Exercise): boolean {
  if (isFootwork(ex)) return false
  if (ex.category_slug === 'cod' && ex.sprint_type === null && (ex.intensity_score ?? 10) <= 4) return true
  if (ex.plyo_type === 'submaximal' && ex.sprint_type === null && (ex.intensity_score ?? 10) <= LOW_QUICK_FEET_MAX_INTENSITY) return true
  return isCnsMicroDoseExercise(ex)
}

/** Phase b: nur Mobility in Bewegung — statische (Halten) und beladene nicht. */
const movingMobility = (ex: V3Exercise): boolean => ex.mobility_type !== 'static' && ex.mobility_type !== 'loaded'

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
  const usedSlugs = new Set<string>(input.daySlugs ?? [])
  // Familien des ganzen Tages (Hauptteil + Rahmen) — hart, anders als die
  // weiche Familien-Sperre je Rahmen-Teil unten.
  const usedDayFamilies = new Set<string>(input.dayFamilies ?? [])
  // Wochensperre nur im Warm-up (weich: ohne Alternative wiederholt).
  const weekUsed = input.weekUsed ?? new Set<string>()
  // Höchstens eine Bodenübung je Warm-up (18.12.), hart.
  let warmupFloor = false
  const pick = (blockType: 'warmup' | 'cooldown', index: number, role: ExerciseRole, cands: V3Exercise[], families: Set<string>): Selection | null => {
    const unused = cands.filter((ex) => !usedSlugs.has(ex.slug) && !usedDayFamilies.has(dayFamily(ex))
      && !(blockType === 'warmup' && warmupFloor && ex.is_floor))
    const notThisWeek = blockType === 'warmup' ? unused.filter((ex) => !weekUsed.has(ex.slug)) : unused
    const pool = notThisWeek.length > 0 ? notThisWeek : unused
    const fresh = pool.filter((ex) => !families.has(exerciseFamily(ex.slug)))
    const options = fresh.length > 0 ? fresh : pool
    const key = `${weekBlock}:${dow}:${blockType}:${index}`
    const best = pickBest(options, ctx, { ...seed, slotKey: key })
    if (best === null) return null
    usedSlugs.add(best.exercise.slug)
    usedDayFamilies.add(dayFamily(best.exercise))
    families.add(exerciseFamily(best.exercise.slug))
    if (blockType === 'warmup' && best.exercise.is_floor) warmupFloor = true
    const slot: Slot = { role, key, weekBlock, dayOfWeek: dow, blockType, index }
    return { slot, exercise: best.exercise, reason: best.reason, candidateCount: options.length }
  }

  /** Kandidaten nach Punktwert, Gleichstand über seedRank (Rotation je Nutzer und Plan). */
  const rankedFor = (cands: V3Exercise[], key: string): V3Exercise[] => cands
    .map((ex) => ({ ex, score: scoreCandidate(ex, ctx).score, rank: seedRank(seed.userId, seed.planCount, key, ex.slug) }))
    .sort((a, b) => b.score - a.score || a.rank - b.rank || (a.ex.slug < b.ex.slug ? -1 : 1))
    .map((r) => r.ex)

  // Warm-up
  const warmup: Selection[] = []
  const warmupFamilies = new Set<string>()
  const warmupPool = input.pool.filter(offLane)
  // a) Puls: eine Übung (2–3 min, Dosierung in assemble).
  const pulse = pick('warmup', warmup.length, 'puls', byRole(warmupPool, 'puls'), warmupFamilies)
  if (pulse) warmup.push(pulse)
  // b) Dynamische Mobility: 2, an kurzen Tagen (30/45 min) 1.
  const mobility = targeted(byRole(warmupPool, 'warmup_mobility').filter((ex) => warmupMobilityOk(ex) && movingMobility(ex)), prepRegions)
  for (let i = 0; i < (compact ? 1 : 2); i++) {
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

  // Leiter-Tag: 2–3 Drills am Ende des Warm-ups, ersetzen die Mini-Dosis (18.12.).
  // Wochensperre hart: ein Drill höchstens 1× je Woche (auch gegen die Sprint-Einheit,
  // weekUsed); ohne freien Drill gibt es das normale Warm-up.
  const ladderRanked = rankedFor(byRole(warmupPool, 'mini_dosis').filter((ex) => isWarmupLadder(ex) && !usedSlugs.has(ex.slug) && !usedDayFamilies.has(dayFamily(ex))), `${weekBlock}:${dow}:warmup:ladder`)
  const ladder = input.ladderDay
    ? pickLadderDrills(ladderRanked.filter((ex) => !weekUsed.has(ex.slug)))
    : []
  for (const ex of ladder) {
    usedSlugs.add(ex.slug)
    usedDayFamilies.add(dayFamily(ex))
    const index = warmup.length
    warmup.push({
      slot: { role: 'mini_dosis', key: `${weekBlock}:${dow}:warmup:${index}`, weekBlock, dayOfWeek: dow, blockType: 'warmup', index },
      exercise: ex, reason: 'Leiter', candidateCount: ladder.length,
    })
  }

  if (ladder.length === 0 && needsCnsMicroDose(blocks) && !day.suppress_micro_dose) {
    // Mini-Dosis = v2-CNS-Mikro-Dosis: dieselbe Bedingung (u. a. Intensität ≤ 4).
    const all = byRole(warmupPool, 'mini_dosis').filter(microDoseOk)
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
  const baseCooldown = compact ? 2 : 3
  for (let i = 0; i < baseCooldown + (input.extraCooldown ?? 0); i++) {
    const sel = pick('cooldown', i, 'cooldown', i === 0 ? cooldownPool : staticPool, cooldownFamilies)
    if (!sel) break
    cooldown.push(i >= baseCooldown ? { ...sel, slot: { ...sel.slot, extra: true } } : sel)
  }

  return { warmup, cooldown }
}
