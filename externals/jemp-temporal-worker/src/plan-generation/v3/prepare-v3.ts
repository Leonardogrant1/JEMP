// Generator v3: Vorbereitung (Spec §5). Lädt alle Daten und setzt die pure
// v3-Bausteine zu einem 4-Wochen-Plan zusammen. Alle Sessions reisen als
// prebuiltSessions, sessionBuildInputs bleibt leer (kein LLM).
// Das Laden ist bewusst aus prepare-v2 kopiert, nicht herausgelöst (Ruling
// Task 15): v2 wird nach dem Umstieg gelöscht (Spec §10.7).

import { sportAvoidedConstraints, type SportAvoidedTagRow } from '../v2/sport-avoided-tags'
import { equipmentGroupsByExercise } from '../equipment-groups'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildWeekLayout, type WeekLayout } from '../week-layout'
import type { PrepareResult } from '../generate-plan'
import { buildLoadInputs, isPowerLoadable, type LoadContext } from '../v2/load'
import { isLoadable, isWeightLoaded, type V2Exercise } from '../v2/pool'
import { toPatternFamily } from '../v2/plane-emphasis'
import { buildInjuryExclusions, filterRowsByInjury, computeInjuryAdjusted, detectPriorityConflicts } from '../v2/injury-constraints'
import { conditioningPoolSlugs } from '../v2/build-simple-sessions'
import { pickFinisherFormat, type ConditioningFormat } from '../v2/conditioning-format'
import { dosableInBlock, type DosingContext } from '../v2/apply-dosing'
import { mobilityMetaFor } from '../v2/frame-mobility'
import type { DosingExercise, DosingGoal, DosingRule } from '../v2/dosing'
import { inSportGroups, makeExerciseFilter, makeSportGate, usableEquipmentIds, warnMissingEnvironments, type ExerciseFilterMaps } from '../v2/exercise-filter'
import { selectAll } from '../select-all'
import { defaultEnvironmentId, environmentForDay } from '../day-environment'
import { ACUTE_INJURY_NOTE, buildUserContext, MEASURED_SPRINT_MAX_AGE_DAYS, type PlanGenerationInputV2 } from '../v2/prepare-v2'
import type { PlannedSessionLike } from '../v2/build-speed-session'
import { DIMENSION_KEYS, resolvePriorities, weightsFor } from './priorities'
import { allocateQuota, spreadQuota } from './quota'
import { blocksForWeekBlock, buildSlots, plyoCapForLevel } from './slots'
import { withBalanceTargets } from './balance'
import { pullRatioForWeight } from '../v2/strength-balance'
import { loadClassOf } from './load-class'
import { selectPlan, type PreviousPlan } from './select'
import { buildFrame } from './frame'
import { isWarmupLadder, sportStyleOk } from './candidates'
import { exerciseCountRange, fillDay, isDayBeforeGame, ladderWarmupDays, miniPlyoKinds, type DayFill, type FillEnv } from './fill'
import { dosingModeFor } from '../v2/run-session-v2'
import { buildPrebuiltForBlock, conditioningWeightsFromPriorities, prebuiltKeysByDay, speedLadderSlugs } from './prebuilt'
import { assemblePlan, assembleTrainingDay, frameKey, type AssembleContext, type FrameSelections } from './assemble'
import { blockForRole } from './data-check'
import { exerciseFamily } from '../v2/week-variation'
import { dayFamily, FAMILY_EXEMPT_SLUGS } from './family'
import type { AccessoryFocus, ExerciseRole, PowerType, PriorityDimension, PriorityRow, Selection, Slot, V3Exercise, WeekBlock } from './types'

export type PlanGenerationInputV3 = PlanGenerationInputV2 & {
  athletic_group: string | null
  sport_id: string | null
}

const SPRINT_METRIC_SLUGS = ['10m_sprint_time', '30m_sprint_time', '10m_sprint_flying_time']
const QUICK_REGEN_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000
const CONDITIONING_FORMATS = new Set<string>(['extensive', 'intensive', 'rounds'])

const DAY_NAMES: Record<number, string> = {
  1: 'Montag', 2: 'Dienstag', 3: 'Mittwoch', 4: 'Donnerstag', 5: 'Freitag', 6: 'Samstag', 7: 'Sonntag',
}

// ── Pure Hilfsfunktionen ──────────────────────────────────────────────────

/** Schnelles Neu-Generieren (Spec 5.2a): voriger Plan jünger als 7 Tage oder
 *  noch ohne abgeschlossene Session. Ohne vorigen Plan: false. */
export function isQuickRegen(prev: { created_at: string; hasCompletedSession: boolean } | null, now: Date): boolean {
  if (prev === null) return false
  if (now.getTime() - new Date(prev.created_at).getTime() < QUICK_REGEN_DAYS * DAY_MS) return true
  return !prev.hasCompletedSession
}

export type PreviousRow = {
  slot_key: string | null
  assigned_pattern: string | null
  pattern_emphasis: string | null
  slug: string | null
}

/** Voriger Plan für selectPlan: slot_key → Slug (Altpläne ohne slot_key: leer),
 *  schwere Zeilen → Muster → Slug. Mehrere schwere Slugs je Muster (z. B. je
 *  Umgebung getrennt gewählt): der zum kleinsten Slot-Schlüssel, damit es
 *  deterministisch bleibt — einer reicht für den Ausschluss. */
export function buildPreviousPlan(
  prev: { created_at: string; hasCompletedSession: boolean } | null,
  rows: PreviousRow[],
  now: Date,
): PreviousPlan | null {
  if (prev === null) return null
  const slugBySlotKey: Record<string, string> = {}
  const heavy = new Map<string, { slug: string; key: string }>()
  for (const r of rows) {
    if (!r.slug) continue
    if (r.slot_key) slugBySlotKey[r.slot_key] = r.slug
    if (r.pattern_emphasis !== 'heavy' || !r.assigned_pattern) continue
    const key = r.slot_key ?? ''
    const cur = heavy.get(r.assigned_pattern)
    if (!cur || key < cur.key || (key === cur.key && r.slug < cur.slug)) heavy.set(r.assigned_pattern, { slug: r.slug, key })
  }
  return {
    quick: isQuickRegen(prev, now),
    slugBySlotKey,
    heavySlugByPattern: Object.fromEntries([...heavy].map(([pattern, v]) => [pattern, v.slug])),
  }
}

/** Lastklasse einer Übung am Tag: höchste Klasse ihres am Tag nutzbaren Equipments. */
export function loadClassForDay(
  exerciseEquipIds: Iterable<string>,
  usable: Set<string>,
  equipmentSlugById: Map<string, string>,
): 1 | 2 | 3 {
  const slugs: string[] = []
  for (const id of exerciseEquipIds) {
    if (!usable.has(id)) continue
    const slug = equipmentSlugById.get(id)
    if (slug) slugs.push(slug)
  }
  return loadClassOf(slugs)
}

/** Rollen, die die Übung im Generator wirklich füllen darf: ohne Dosierungsregel
 *  im Block der Rolle fällt die Rolle weg (Daten-Gate wie v2 dosable — sonst
 *  bricht applyDosingRules ab). Max-Speed-Sprints ohne Freigabe (gemessener
 *  Sprint, Distanz ≥ 20 m) verlieren die Sprint-Rolle (wie v2 sprintPool). */
/** Einsteiger: Kraft-Level bekannt und unter 30 (Spec Einsteiger 18.12.). */
export const BEGINNER_LEVEL = 30
export const isBeginner = (strengthLevel: number | null): boolean => strengthLevel !== null && strengthLevel < BEGINNER_LEVEL

export function usableRoles(
  ex: V3Exercise,
  opts: { isDosable: (blockType: string) => boolean; allowMaxVelocity: boolean },
): ExerciseRole[] {
  return ex.roles.filter((role) => {
    if (role === 'sprint' && ex.sprint_type === 'max_velocity' && !opts.allowMaxVelocity) return false
    const block = blockForRole(ex, role)
    return block === null || opts.isDosable(block)
  })
}

/** Schlüssel mit Gewicht ≥ 1, absteigend; Gleichstand alphabetisch. */
export function fallbackOrderOf(weights: Record<string, number>): string[] {
  return Object.keys(weights)
    .filter((k) => weights[k] >= 1)
    .sort((a, b) => (weights[b] - weights[a]) || (a < b ? -1 : a > b ? 1 : 0))
}

/** Konditions-Formate je Tag aus prebuiltKeysByDay: nur extensive|intensive|rounds.
 *  Ein unbekannter Schlüssel bekommt eine Note und kein Format (der v2-Builder
 *  wählt dann selbst) — kein stiller Fallback. */
export function conditioningFormatsByDay(
  keys: Map<number, string>,
  weekBlock: WeekBlock,
): { formats: Map<number, ConditioningFormat>; notes: string[] } {
  const formats = new Map<number, ConditioningFormat>()
  const notes: string[] = []
  for (const [dow, key] of keys) {
    if (CONDITIONING_FORMATS.has(key)) formats.set(dow, key as ConditioningFormat)
    else notes.push(`${weekBlock} Tag ${dow}: Konditions-Format ${key} unbekannt — Format aus dem v2-Builder`)
  }
  return { formats, notes }
}

/** Plyo-Block (18.12.): jeder Tag hat mindestens einen Sprung — höchstens ein
 *  Schwung je Plyo-Tag. Was darüber liegt, geht an die schwerer gewichtete
 *  Sprung-Art (max_jump/quick_feet), sofern eine Gewicht ≥ 1 hat. */
export function capSwingPerDay(counts: Record<string, number>, slots: Slot[], weights: Record<string, number>): Record<string, number> {
  const days = new Set(slots.map((s) => `${s.weekBlock}:${s.dayOfWeek}`)).size
  const excess = (counts.swing ?? 0) - days
  const jump = fallbackOrderOf({ max_jump: weights.max_jump ?? 0, quick_feet: weights.quick_feet ?? 0 })[0]
  if (excess <= 0 || !jump) return counts
  return { ...counts, swing: days, [jump]: (counts[jump] ?? 0) + excess }
}

/** Kontingente (Spec 5.1) über die Slots von A und B zusammen: je Dimension
 *  allocateQuota + spreadQuota. Feste Dimension (slot.dimension) → quotaBySlot,
 *  weiche (slot.softDimension, Plyo-Richtung) → softTargetBySlot; beide werden
 *  unabhängig voneinander verteilt. strength_plane getrennt je Musterfamilie über
 *  die normalen Kraft-Slots, Schlüssel = Ebene → planeTargetBySlot. */
export function quotasForSlots(
  slots: Slot[],
  lookup: (dimension: PriorityDimension, key: string) => number,
): { quotaBySlot: Map<string, string>; planeTargetBySlot: Map<string, string | null>; softTargetBySlot: Map<string, string> } {
  const quotaBySlot = new Map<string, string>()
  const planeTargetBySlot = new Map<string, string | null>()
  const softTargetBySlot = new Map<string, string>()
  for (const dimension of Object.keys(DIMENSION_KEYS) as PriorityDimension[]) {
    const dimSlots = slots.filter((s) => s.dimension === dimension)
    if (dimension === 'strength_plane') {
      const families = [...new Set(dimSlots.map((s) => toPatternFamily(s.pattern ?? '')))].sort()
      for (const family of families) {
        const famSlots = dimSlots.filter((s) => toPatternFamily(s.pattern ?? '') === family)
        const weights: Record<string, number> = {}
        for (const plane of ['sagittal', 'frontal', 'transverse']) weights[plane] = lookup(dimension, `${family}:${plane}`)
        const assigned = spreadQuota(famSlots, allocateQuota(weights, famSlots.length), weights)
        for (const [slotKey, plane] of assigned) planeTargetBySlot.set(slotKey, plane)
      }
      continue
    }
    const weights: Record<string, number> = {}
    for (const key of DIMENSION_KEYS[dimension]) weights[key] = lookup(dimension, key)
    const spread = (target: Map<string, string>, of: Slot[]) => {
      if (of.length === 0) return
      let counts = allocateQuota(weights, of.length)
      if (dimension === 'power_type') counts = capSwingPerDay(counts, of, weights)
      for (const [slotKey, key] of spreadQuota(of, counts, weights)) target.set(slotKey, key)
    }
    spread(quotaBySlot, dimSlots)
    if (dimension !== 'plyo_direction') spread(softTargetBySlot, slots.filter((s) => s.softDimension === dimension))
  }
  // Ausgeschlossene Power-Arten (MD-2 ohne Max-Sprünge): die nächste erlaubte Art nach Gewicht.
  const powerWeights = Object.fromEntries(DIMENSION_KEYS.power_type.map((k) => [k, lookup('power_type', k)]))
  for (const s of slots) {
    const assigned = quotaBySlot.get(s.key)
    if (!s.excludePowerKinds || !assigned || !s.excludePowerKinds.includes(assigned)) continue
    const allowed = fallbackOrderOf(powerWeights).find((k) => !s.excludePowerKinds!.includes(k))
    if (allowed) quotaBySlot.set(s.key, allowed)
    else quotaBySlot.delete(s.key)
  }
  // Plyo-Richtung (18.12.) nach der Power-Art: Rotation auf allen Plätzen außer
  // den Sprung-Plätzen im Unterkörper-Block (die teilen sich vertical/horizontal/lateral).
  const directionSlots = slots.filter((s) => s.softDimension === 'plyo_direction')
  const rotationOk = (s: Slot) => s.plyoVariant !== 'lower' || (quotaBySlot.get(s.key) ?? s.quotaKey) === 'swing'
  for (const [of, rotation] of [[directionSlots.filter(rotationOk), true], [directionSlots.filter((s) => !rotationOk(s)), false]] as const) {
    if (of.length === 0) continue
    const weights: Record<string, number> = {}
    for (const key of DIMENSION_KEYS.plyo_direction) weights[key] = key === 'rotational' && !rotation ? 0 : lookup('plyo_direction', key)
    for (const [slotKey, key] of spreadQuota(of, allocateQuota(weights, of.length), weights)) softTargetBySlot.set(slotKey, key)
  }
  // Jeder Plyo-Tag behält einen Sprung: ein Sprung-Platz bekommt eine Richtung
  // ohne Rotation (sonst zieht das Rotations-Ziel alle Plätze auf Würfe).
  const noRotation = fallbackOrderOf(Object.fromEntries(DIMENSION_KEYS.plyo_direction
    .filter((k) => k !== 'rotational').map((k) => [k, lookup('plyo_direction', k)])))[0]
  const byDay = new Map<string, Slot[]>()
  for (const s of directionSlots) byDay.set(`${s.weekBlock}:${s.dayOfWeek}`, [...(byDay.get(`${s.weekBlock}:${s.dayOfWeek}`) ?? []), s])
  for (const daySlots of byDay.values()) {
    const jumps = daySlots.filter((s) => (quotaBySlot.get(s.key) ?? s.quotaKey) !== 'swing')
    if (noRotation && jumps.length > 0 && jumps.every((s) => softTargetBySlot.get(s.key) === 'rotational')) {
      softTargetBySlot.set(jumps[jumps.length - 1].key, noRotation)
    }
  }
  return { quotaBySlot, planeTargetBySlot, softTargetBySlot }
}

// ── IO + Verdrahtung ──────────────────────────────────────────────────────

export async function prepareGenerationV3(
  input: PlanGenerationInputV3,
  supabase: SupabaseClient,
): Promise<PrepareResult> {
  const notes: string[] = []
  const now = new Date()

  // ── 1. Laden (Kopie aus prepare-v2 Abschnitt 1, plus v3-Felder) ──────────
  // Katalog-Tabellen seitenweise (selectAll): über 1000 Zeilen schnitte PostgREST still ab.
  const [{ data: exerciseRows, error: exerciseError }, { data: exerciseEnvRows, error: exerciseEnvError }, { data: exerciseEquipRows, error: exerciseEquipError }, { data: environmentRows }, { data: exerciseContraindicationRows, error: exerciseContraindicationsError }] = await Promise.all([
    selectAll((from, to) => supabase.from('exercises').select('id, slug, name, body_region, dominant_region, strength_pattern, plyo_type, plyo_slot, plyo_direction, isometric_type, family, one_rm_metric_id, load_adds_bodyweight, dosing_override, core_type, sprint_type, covered_patterns, laterality, min_level, max_level, intensity_score, measurement_type, exercise_type, mobility_type, movement_type, is_explosive, is_sport_specific, roles, heavy_ok, focus, role_max_level, power_type, crosses_feet, fight_stance, rotation_lower_body_driven, is_combo, is_floor, categories(id, slug)').eq('is_live', true).order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_environments').select('exercise_id, environment_id').order('exercise_id').order('environment_id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_equipments').select('exercise_id, equipment_id, requirement_group').order('id').range(from, to)),
    supabase.from('environments').select('id, slug'),
    selectAll((from, to) => supabase.from('exercise_contraindications').select('exercise_id, contraindication_tags(slug)').order('exercise_id').order('contraindication_tag_id').range(from, to)),
  ])
  if (exerciseError) throw new Error(`Failed to load exercises: ${exerciseError.message}`)
  // Ohne Ort gilt eine Übung als nirgends erlaubt — ein Ladefehler sperrte sonst den ganzen Katalog.
  if (exerciseEnvError) throw new Error(`Failed to load exercise environments: ${exerciseEnvError.message}`)
  if (exerciseEquipError) throw new Error(`Failed to load exercise equipments: ${exerciseEquipError.message}`)
  if (exerciseContraindicationsError) {
    throw new Error(`Failed to load exercise contraindications: ${exerciseContraindicationsError.message}`)
  }
  const tagsByExercise = new Map<string, Set<string>>()
  for (const r of exerciseContraindicationRows ?? []) {
    const slug = (r.contraindication_tags as { slug?: string } | null)?.slug
    if (!slug) continue
    if (!tagsByExercise.has(r.exercise_id)) tagsByExercise.set(r.exercise_id, new Set())
    tagsByExercise.get(r.exercise_id)!.add(slug)
  }
  const [{ data: exerciseRegionRows }, { data: exerciseBlockRows }] = await Promise.all([
    selectAll((from, to) => supabase.from('exercise_regions').select('exercise_id, region, role').order('exercise_id').order('region').range(from, to)),
    // Legacy-Blocktags: v3 wählt nicht darüber, aber die wiederverwendeten
    // v2-Bausteine (isCnsMicroDoseExercise für COD-Drills, Mobility-Builder,
    // Speed-Warm-up) lesen sie noch — ohne sie wiche das Prebuilt von v2 ab.
    selectAll((from, to) => supabase.from('exercise_blocks').select('exercise_id, block_types(slug)').order('id').range(from, to)),
  ])

  const [{ count: planCountRaw }, { data: sportGroupRows }, { data: priorityRows, error: priorityError }, { data: sportAvoidedRows, error: sportAvoidedError }] = await Promise.all([
    supabase.from('workout_plans').select('id', { count: 'exact', head: true }).eq('user_id', input.user_id),
    selectAll((from, to) => supabase.from('exercise_sport_groups').select('exercise_id, sport_group').order('exercise_id').order('sport_group').range(from, to)),
    selectAll((from, to) => supabase.from('sport_priorities').select('athletic_group, sport_id, dimension, key, weight').order('id').range(from, to)),
    supabase.from('sport_avoided_tags').select('athletic_group, sport_id, contraindication_tags(slug)'),
  ])
  // Gemiedene Merkmale der Sportart: ein Ladefehler darf nicht wie „nichts gemieden“ aussehen.
  if (sportAvoidedError) throw new Error(`Failed to load sport avoided tags: ${sportAvoidedError.message}`)
  // Ohne Prioritäten gälte überall Gewicht 1 — ein Ladefehler darf nicht so aussehen.
  if (priorityError) throw new Error(`Failed to load sport priorities: ${priorityError.message}`)
  const sportGroupsByExercise = new Map<string, Set<string>>()
  for (const r of sportGroupRows ?? []) {
    if (!sportGroupsByExercise.has(r.exercise_id)) sportGroupsByExercise.set(r.exercise_id, new Set())
    sportGroupsByExercise.get(r.exercise_id)!.add(r.sport_group)
  }
  const sportGate = makeSportGate(sportGroupsByExercise, input.sport_group_name || undefined, input.athletic_group)
  // Wie v2: Anzahl bisheriger Pläne (der neue ist noch nicht gespeichert).
  const planCount = planCountRaw ?? 0
  const priority = resolvePriorities((priorityRows ?? []) as PriorityRow[], input.athletic_group, input.sport_id)
  // Ziehen : Drücken je Woche aus den Daten (strength_balance/pull).
  const pullRatio = pullRatioForWeight(priority('strength_balance', 'pull'))

  const [{ data: dosingRuleRows, error: dosingRulesError }, { data: historyRows, error: historyError }] = await Promise.all([
    supabase.from('dosing_rules').select('block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds'),
    supabase.rpc('fn_exercise_dosing_history', { p_user_id: input.user_id }),
  ])
  if (dosingRulesError) throw new Error(`Failed to load dosing rules: ${dosingRulesError.message}`)
  if (historyError) throw new Error(`Failed to load exercise dosing history: ${historyError.message}`)
  const oneRmMetricIds = [...new Set((exerciseRows ?? []).map((r: any) => r.one_rm_metric_id as string | null).filter((id): id is string => !!id))]
  const [{ data: topSetRows, error: topSetError }, { data: oneRmRows, error: oneRmError }, { data: weightRow, error: weightError }] = await Promise.all([
    supabase.rpc('fn_exercise_last_top_sets', { p_user_id: input.user_id }),
    oneRmMetricIds.length > 0
      ? supabase.from('metric_entries').select('metric_id, value, created_at')
        .eq('user_id', input.user_id).in('metric_id', oneRmMetricIds).order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    supabase.from('user_profiles').select('weight_in_kg').eq('id', input.user_id).maybeSingle(),
  ])
  if (topSetError) throw new Error(`Failed to load last top sets: ${topSetError.message}`)
  if (oneRmError) throw new Error(`Failed to load 1RM metrics: ${oneRmError.message}`)
  if (weightError) throw new Error(`Failed to load body weight: ${weightError.message}`)
  const loadInputs = buildLoadInputs({
    exercises: (exerciseRows ?? []) as any[], topSets: (topSetRows ?? []) as any[], oneRmEntries: (oneRmRows ?? []) as any[],
  })
  const bodyweightKg = weightRow?.weight_in_kg != null ? Number(weightRow.weight_in_kg) : null
  const dosingRules = (dosingRuleRows ?? []) as DosingRule[]
  if (dosingRules.length === 0) throw new Error('dosing_rules ist leer — ohne Regeln gibt es keine Dosierung')
  const dosingGoal: DosingGoal = input.training_focus ?? 'strength'
  const completedByExerciseId = new Map<string, number>(
    ((historyRows ?? []) as Array<{ exercise_id: string; completed_count: number }>).map((r) => [r.exercise_id, r.completed_count]))
  const dosingMeta = (e: V2Exercise): DosingExercise => ({
    slug: e.slug, measurement_type: e.measurement_type, laterality: e.laterality,
    plyo_slot: e.plyo_slot ?? null, isometric_type: e.isometric_type ?? null, dosing_override: e.dosing_override ?? null,
  })
  const undosable = new Set<string>()

  const envByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEnvRows ?? []) {
    if (!envByExercise.has(r.exercise_id)) envByExercise.set(r.exercise_id, new Set())
    envByExercise.get(r.exercise_id)!.add(r.environment_id)
  }
  warnMissingEnvironments(exerciseRows ?? [], envByExercise, 'v3')
  const equipByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEquipRows ?? []) {
    if (!equipByExercise.has(r.exercise_id)) equipByExercise.set(r.exercise_id, new Set())
    equipByExercise.get(r.exercise_id)!.add(r.equipment_id)
  }
  const { data: equipmentRows, error: equipmentError } = await supabase.from('equipments').select('id, slug, always_available')
  if (equipmentError) throw new Error(`Failed to load equipments: ${equipmentError.message}`)
  const equipmentSlugById = new Map((equipmentRows ?? []).map((r: any) => [r.id as string, r.slug as string]))
  const equipmentSlugsOf = (exerciseId: string): string[] =>
    [...(equipByExercise.get(exerciseId) ?? [])].map((id) => equipmentSlugById.get(id) ?? '')
  const isBodyweightOnly = (exerciseId: string): boolean => !isLoadable(equipmentSlugsOf(exerciseId))
  const regionsByExercise = new Map<string, Array<{ region: string; role: string }>>()
  for (const r of exerciseRegionRows ?? []) {
    if (!regionsByExercise.has(r.exercise_id)) regionsByExercise.set(r.exercise_id, [])
    regionsByExercise.get(r.exercise_id)!.push({ region: r.region, role: r.role })
  }
  const blocksByExercise = new Map<string, string[]>()
  for (const r of exerciseBlockRows ?? []) {
    const slug = (r.block_types as { slug?: string } | null)?.slug
    if (!slug) continue
    if (!blocksByExercise.has(r.exercise_id)) blocksByExercise.set(r.exercise_id, [])
    blocksByExercise.get(r.exercise_id)!.push(slug)
  }
  const filterMaps: ExerciseFilterMaps = {
    envByExercise, equipByExercise, equipGroupsByExercise: equipmentGroupsByExercise(exerciseEquipRows ?? []),
    alwaysAvailableEquip: new Set((equipmentRows ?? []).filter((r: any) => r.always_available).map((r: any) => r.id as string)),
    userEnvs: new Set(input.environment_ids),
    userEquip: new Set(input.equipment_ids),
    equipmentEnvs: new Map((input.equipment_environments ?? []).map((ee) => [ee.equipment_id, new Set(ee.environment_ids)])),
    levelByCategoryId: new Map<string, number>(input.category_levels.map((cl: { category_id: string; level_score: number }) => [cl.category_id, cl.level_score])),
    hasLevelData: input.category_levels.length > 0,
  }

  // Verletzungen: einmal auf die Rows, vor jeder Ableitung (wie v2).
  const injuryExclusions = buildInjuryExclusions(input.injury_constraints ?? [], tagsByExercise)
  // Gemiedene Merkmale der Sportart (18.12., z. B. Dips bei Überkopfsport): derselbe
  // Weg, aber getrennt — der Plan gilt dadurch nicht als verletzungsbedingt angepasst.
  const sportExclusions = buildInjuryExclusions(
    sportAvoidedConstraints((sportAvoidedRows ?? []) as SportAvoidedTagRow[], input.athletic_group, input.sport_id), tagsByExercise)
  const allowedRows = filterRowsByInjury(filterRowsByInjury(exerciseRows ?? [], injuryExclusions), sportExclusions)
  const injuryAdjusted = computeInjuryAdjusted(injuryExclusions, exerciseRows ?? [])
  const injuryConflicts = detectPriorityConflicts(exerciseRows ?? [], allowedRows, input.pillar_levels)
  if ((exerciseRows ?? []).length > 0 && allowedRows.length < (exerciseRows ?? []).length * 0.7) {
    const total = (exerciseRows ?? []).length
    notes.push(`Verletzungs-Constraints filtern ${total - allowedRows.length} von ${total} Übungen — Pool stark reduziert`)
  }

  // ── 2. Max-Speed-Freigabe (wie v2 Abschnitt 2) ───────────────────────────
  const since = new Date(now.getTime() - MEASURED_SPRINT_MAX_AGE_DAYS * DAY_MS).toISOString()
  const { data: sprintEntries } = await supabase
    .from('metric_entries')
    .select('id, metrics!inner(slug)')
    .eq('user_id', input.user_id)
    .in('metrics.slug', SPRINT_METRIC_SLUGS)
    .gte('created_at', since)
    .limit(1)
  const allowMaxVelocity = (sprintEntries ?? []).length > 0 && input.sprint_distance !== null && input.sprint_distance !== 'under_20m'

  // ── 3. Voriger Plan (Spec 5.2a) ──────────────────────────────────────────
  const previous = await loadPreviousPlan(supabase, input.user_id, now)

  // ── Katalog je Tag als V3Exercise ────────────────────────────────────────
  const dayEnvById = new Map((input.day_environments ?? []).map((de) => [de.day_of_week, de.environment_id]))
  const toV3 = (row: any, envId: string | null): V3Exercise => {
    const categoryId = (row.categories as { id?: string } | null)?.id
    const base: V3Exercise = {
      id: row.id, slug: row.slug, name: row.name,
      category_slug: row.categories?.slug ?? '',
      body_region: row.body_region, dominant_region: row.dominant_region,
      strength_pattern: row.strength_pattern, plyo_type: row.plyo_type,
      plyo_slot: row.plyo_slot ?? null, plyo_direction: row.plyo_direction ?? null,
      isometric_type: row.isometric_type ?? null,
      family: row.family ?? null,
      dosing_override: row.dosing_override ?? null,
      core_type: row.core_type, sprint_type: row.sprint_type,
      covered_patterns: row.covered_patterns, laterality: row.laterality,
      min_level: row.min_level, max_level: row.max_level,
      intensity_score: row.intensity_score, measurement_type: row.measurement_type,
      exercise_type: row.exercise_type ?? null,
      mobility_type: row.mobility_type ?? null,
      legacy_block_slugs: blocksByExercise.get(row.id) ?? null,
      movement_type: row.movement_type ?? 'sagittal', is_explosive: row.is_explosive ?? false,
      regions: regionsByExercise.get(row.id) ?? null,
      is_sport_specific: row.is_sport_specific ?? false,
      preferred: inSportGroups(sportGroupsByExercise.get(row.id), input.sport_group_name, input.athletic_group),
      light_only: injuryExclusions.lightOnlyIds.has(row.id),
      roles: (row.roles ?? []) as ExerciseRole[],
      heavy_ok: row.heavy_ok ?? false,
      focus: (row.focus ?? null) as AccessoryFocus | null,
      role_max_level: row.role_max_level ?? null,
      power_type: (row.power_type ?? null) as PowerType | null,
      rotation_lower_body_driven: !!row.rotation_lower_body_driven,
      is_combo: !!row.is_combo,
      is_floor: !!row.is_floor,
      medicine_ball: equipmentSlugsOf(row.id).includes('medicine_ball'),
      load_class: loadClassForDay(equipByExercise.get(row.id) ?? [], usableEquipmentIds(filterMaps, envId), equipmentSlugById),
      // Level wie v2: je Kategorie der Übung; ohne Level-Daten unbekannt.
      user_level: filterMaps.hasLevelData && categoryId ? (filterMaps.levelByCategoryId.get(categoryId) ?? null) : null,
    }
    base.roles = usableRoles(base, {
      allowMaxVelocity,
      isDosable: (blockType) => {
        if (dosableInBlock(dosingMeta(base), blockType, { goal: dosingGoal, rules: dosingRules })) return true
        undosable.add(`${base.slug}@${blockType}`)
        return false
      },
    })
    return base
  }
  const poolCache = new Map<string, V3Exercise[]>()
  const cached = (key: string, build: () => V3Exercise[]): V3Exercise[] => {
    if (!poolCache.has(key)) poolCache.set(key, build())
    return poolCache.get(key)!
  }
  // Sport-Gate, dazu Leiter-Drills nach Sportstil (Überkreuzen/Kampfstand, 18.12.).
  // Leiter-Gewicht 0 (Kraft-/Ausdauersport): keine Übung, die eine Leiter braucht.
  const noLadder = priority('footwork', 'ladder') === 0
  const visibleRows = allowedRows.filter((r: any) => sportGate(r) && sportStyleOk(r, input.athletic_group)
    && !(noLadder && equipmentSlugsOf(r.id).includes('agility_ladder')))
  // Ort je Tag (18.12.): erst der Ort, dann die Übungen — auch ohne festen Tages-Ort.
  const defaultEnvId = defaultEnvironmentId(filterMaps, visibleRows, equipmentSlugById)
  const envForDay = environmentForDay(dayEnvById, defaultEnvId)
  // v3-Katalog: Höchstlevel ignoriert, das Level-Gate macht withinRoleLevel.
  const v3Pool = (envId: string | null) => cached(`v3:${envId ?? '*'}`, () =>
    visibleRows.filter(makeExerciseFilter(filterMaps, envId, { ignoreMaxLevel: true })).map((r: any) => toV3(r, envId)))
  // Prebuilt-Pools wie v2 (strikter Filter + Rahmen-Extras über Höchstlevel).
  const strictPool = (envId: string | null) => cached(`strict:${envId ?? '*'}`, () =>
    visibleRows.filter(makeExerciseFilter(filterMaps, envId)).map((r: any) => toV3(r, envId)))
  const frameExtras = (envId: string | null) => cached(`extra:${envId ?? '*'}`, () => {
    const strict = makeExerciseFilter(filterMaps, envId)
    const relaxed = makeExerciseFilter(filterMaps, envId, { ignoreMaxLevel: true })
    return visibleRows.filter((r: any) => relaxed(r) && !strict(r)).map((r: any) => ({ ...toV3(r, envId), above_max_level: true }))
  })
  const poolForDay = (dow: number) => v3Pool(envForDay(dow))

  const outdoorEnvId = (environmentRows ?? []).find((e) => e.slug === 'outdoor')?.id ?? null
  const speedExercises = outdoorEnvId ? strictPool(outdoorEnvId) : strictPool(null)
  const easyJog = speedExercises.find((e) => e.slug === 'easy_jog') ?? null

  // ── 4. Wochenaufbau (v2, unverändert) ────────────────────────────────────
  const layout: WeekLayout = buildWeekLayout({
    available_days: input.preferred_workout_days,
    weekly_schedule: input.weekly_schedule ?? { sessions: [], notes: null },
    load_profile: input.load_profile ?? 'low',
    pillar_levels: input.pillar_levels,
    sprints_covered_by_club: input.sprints_covered_by_club,
    session_minutes: input.max_session_duration,
    day_minutes: input.day_minutes,
    sport_group_name: input.sport_group_name,
    strength_balance: { pull_ratio: pullRatio },
    match_day_rules: true,
  })
  notes.push(...layout.notes)
  const hasSpeedDay = layout.placement.days.some((d) => d.session_type === 'speed')
  if ((input.pillar_levels.cod ?? 0) >= 2 && !hasSpeedDay) {
    notes.push('COD-Fokus ohne Speed-Tag: Richtungswechsel läuft als Mikro-Dosis im Warmup — ein zusätzlicher Trainingstag schafft eine echte Speed-Session')
  }

  // ── 5. Slots + Kontingente ───────────────────────────────────────────────
  // Max-Speed ohne Freigabe bekommt kein Kontingent (die Rolle ist ohnehin weg).
  const lookup = (dimension: PriorityDimension, key: string): number =>
    dimension === 'sprint_type' && key === 'max_velocity' && !allowMaxVelocity ? 0 : priority(dimension, key)
  // Level je Kategorie (Plyo-Obergrenze, Einsteiger beim Auffüllen).
  const categoryIdBySlug = new Map<string, string>()
  for (const r of exerciseRows ?? []) {
    const c = r.categories as { id?: string; slug?: string } | null
    if (c?.id && c.slug) categoryIdBySlug.set(c.slug, c.id)
  }
  const levelOf = (categorySlug: string): number | null => {
    const id = categoryIdBySlug.get(categorySlug)
    return filterMaps.hasLevelData && id ? (filterMaps.levelByCategoryId.get(id) ?? null) : null
  }
  const plyoCap = (variant: 'lower' | 'upper' | null) =>
    plyoCapForLevel(levelOf(variant === 'upper' ? 'upper_body_plyometrics' : 'lower_body_plyometrics'))
  const slots = withBalanceTargets(buildSlots(layout, plyoCap), layout, { overhead: lookup('strength_balance', 'overhead') > 0 })
  const { quotaBySlot, planeTargetBySlot, softTargetBySlot } = quotasForSlots(slots, lookup)
  const fallbackOrder = (d: PriorityDimension) => fallbackOrderOf(weightsFor(lookup, d))

  // ── 6. Auswahl ───────────────────────────────────────────────────────────
  // Leiter (18.12.): Gewicht 0 = gar nicht; im Plyo-Block nur bei schnellen Füßen mit Gewicht 3.
  const ladderWeight = lookup('footwork', 'ladder')
  const footworkInPlyo = ladderWeight > 0 && lookup('power_type', 'quick_feet') >= 3
  const selectionCache = new Map<string, { selections: Selection[]; notes: string[] }>()
  /** Auswahl für Basis- plus Zusatz-Plätze (deterministisch, je Stand gecacht). */
  const selectRun = (extras: Slot[]) => {
    const cacheKey = extras.map((x) => `${x.key}=${x.quotaKey ?? ''}${x.mini ?? ''}`).join('|')
    const hit = selectionCache.get(cacheKey)
    if (hit) return hit
    const r = selectPlan({
      slots: [...slots, ...extras], quotaBySlot, fallbackOrder, poolForDay, planeTargetBySlot, softTargetBySlot,
      userId: input.user_id, planCount, previous, footworkInPlyo,
    })
    selectionCache.set(cacheKey, r)
    return r
  }
  const selectWith = (extras: Slot[]): Selection[] => selectRun(extras).selections

  // ── 7. Rahmen + Auffüllen je Trainingstag × A/B ──────────────────────────
  const trainingDays = layout.placement.days
    .filter((d) => d.session_type === 'training')
    .sort((a, b) => a.day_of_week - b.day_of_week)
  const frames = new Map<string, FrameSelections>()
  // Leiter im Warm-up: höchstens 2 Kraft-Tage je Woche, Plyo-Tage zuerst, nur mit Leiter im Pool.
  const ladderDays = (weekBlock: WeekBlock) => ladderWeight <= 0 ? new Set<number>() : ladderWarmupDays(trainingDays
    .filter((d) => poolForDay(d.day_of_week).some(isWarmupLadder))
    .map((d) => {
      const blocks = blocksForWeekBlock(layout, d.day_of_week, weekBlock)
      return {
        dow: d.day_of_week,
        lowerPlyo: blocks.some((b) => b.block_type === 'plyo' && b.variant !== 'upper'),
        lowerStrength: blocks.some((b) => b.block_type === 'lower_strength'),
      }
    }))
  const ladderDaysBy: Record<WeekBlock, Set<number>> = { A: ladderDays('A'), B: ladderDays('B') }
  // Warm-up-Übungen je Tag (zuletzt gebauter Rahmen): Wochensperre gegen die
  // früheren Tage desselben Wochen-Blocks (18.12.). Tage werden aufsteigend gebaut.
  const warmupSlugsBy = new Map<string, string[]>()
  // Leiter-Drills der Sprint-Einheit haben Vorrang: für die Kraft-Tage der Woche gesperrt (18.12.).
  const speedLadder: Record<WeekBlock, Set<string>> = ladderWeight > 0
    ? { A: speedLadderSlugs(layout, 'A', speedExercises, { userId: input.user_id, planCount }), B: speedLadderSlugs(layout, 'B', speedExercises, { userId: input.user_id, planCount }) }
    : { A: new Set(), B: new Set() }
  const weekUsedFor = (weekBlock: WeekBlock, dow: number) => new Set([...speedLadder[weekBlock], ...trainingDays
    .filter((d) => d.day_of_week < dow)
    .flatMap((d) => warmupSlugsBy.get(frameKey(weekBlock, d.day_of_week)) ?? [])])
  const frameFor = (weekBlock: WeekBlock, day: typeof trainingDays[number], ordinal: number, selections: Selection[], extraCooldown: number): FrameSelections | null => {
    const workout = layout.workouts.find((w) => w.day_of_week === day.day_of_week)
    if (!workout) return null
    // B rotiert gegen den Rahmen desselben Tages in A.
    const fromA = frames.get(frameKey('A', day.day_of_week))
    const usedInA = new Set(weekBlock === 'B' && fromA
      ? [...fromA.warmup, ...fromA.cooldown].filter((s) => s.exercise).map((s) => exerciseFamily(s.exercise!.slug))
      : [])
    const frame = buildFrame({
      workout, day, weekBlock, pool: poolForDay(day.day_of_week), usedInA,
      weekUsed: weekUsedFor(weekBlock, day.day_of_week),
      seed: { userId: input.user_id, planCount },
      // COD-Mikro-Dosis wie v2 codMicroCnsPool: Fokus ≥ 2, kein Speed-Tag, erste zwei Sessions.
      codNarrow: (input.pillar_levels.cod ?? 0) >= 2 && !hasSpeedDay && ordinal < 2,
      ladderDay: ladderDaysBy[weekBlock].has(day.day_of_week),
      daySlugs: new Set(selections
        .filter((s) => s.slot.weekBlock === weekBlock && s.slot.dayOfWeek === day.day_of_week && s.exercise)
        .map((s) => s.exercise!.slug)),
      dayFamilies: new Set(selections
        .filter((s) => s.slot.weekBlock === weekBlock && s.slot.dayOfWeek === day.day_of_week && s.exercise)
        .map((s) => dayFamily(s.exercise!))),
      extraCooldown,
    })
    warmupSlugsBy.set(frameKey(weekBlock, day.day_of_week), frame.warmup.filter((s) => s.exercise).map((s) => s.exercise!.slug))
    return frame
  }

  // ── 8. Kontext für Dosierung, Last und Dauer ────────────────────────────
  const conditioningWeights = weightsFor(lookup, 'conditioning_format')
  const allV3 = uniqueBySlug([...v3Pool(null), ...[...new Set([...dayEnvById.values(), defaultEnvId])].flatMap((env) => v3Pool(env)), ...speedExercises])
  // Finisher-Pool: nur Übungen, die an allen Finisher-Tagen machbar sind.
  const finisherDays = trainingDays.filter((d) => d.carries_conditioning_finisher).map((d) => d.day_of_week)
  const finisherPool = finisherDays.length === 0
    ? conditioningPoolSlugs(strictPool(null))
    : finisherDays.map((dow) => conditioningPoolSlugs(strictPool(envForDay(dow))))
      .reduce((acc, slugs) => acc.filter((s) => slugs.includes(s)))
  const dosing: DosingContext = {
    goal: dosingGoal, rules: dosingRules,
    completedBySlug: Object.fromEntries(allV3
      .filter((e) => (completedByExerciseId.get(e.id) ?? 0) > 0)
      .map((e) => [e.slug, completedByExerciseId.get(e.id)!])),
    exercises: Object.fromEntries(allV3.map((e) => [e.slug, dosingMeta(e)])),
  }
  const loads: LoadContext = {
    bodyweightKg,
    exercises: Object.fromEntries(allV3.filter((e) => !isBodyweightOnly(e.id)).map((e) => [e.slug, loadInputs.get(e.id) ?? {}])),
  }
  const ctx: AssembleContext = {
    dosing, loads,
    measurementBySlug: Object.fromEntries(allV3.filter((e) => e.measurement_type).map((e) => [e.slug, e.measurement_type as string])),
    bodyweightOnlySlugs: new Set(allV3.filter((e) => isBodyweightOnly(e.id)).map((e) => e.slug)),
    powerLoadSlugs: new Set(allV3.filter((e) => isPowerLoadable(equipmentSlugsOf(e.id), e.power_type)).map((e) => e.slug)),
    lightOnlySlugs: new Set(allV3.filter((e) => e.light_only).map((e) => e.slug)),
    mobilityMeta: mobilityMetaFor(allV3, allV3.map((e) => e.slug)),
    finisherPool,
    finisherPoolForDay: (dow) => conditioningPoolSlugs(strictPool(envForDay(dow))),
    finisherFormat: pickFinisherFormat(conditioningWeightsFromPriorities(conditioningWeights)),
    familyBySlug: Object.fromEntries(allV3.filter((e) => !FAMILY_EXEMPT_SLUGS.has(e.slug)).map((e) => [e.slug, dayFamily(e)])),
    planCount,
    perSideSlugs: new Set(allV3.filter((e) => e.laterality === 'unilateral' || e.laterality === 'alternating').map((e) => e.slug)),
    footworkSlugs: new Set(allV3.filter((e) => e.plyo_slot === 'footwork').map((e) => e.slug)),
    beginner: isBeginner(levelOf('strength')),
  }

  // ── 9. Auffüllen ─────────────────────────────────────────────────────────
  // Auffüllen (18.12.): je Tag bis 90–105 % der Zielzeit, A vor B, Tage aufsteigend.
  // Spätere Tage hängen von früheren ab (Familien-Dedupe), nie umgekehrt.
  const strengthLevel = levelOf('strength')
  const gameDays = (input.weekly_schedule?.sessions ?? [])
    .filter((s) => s.type === 'game' || s.type === 'tournament').map((s) => s.day_of_week)
  const fillEnv: FillEnv = { layout, baseSlots: slots, quotaBySlot, lookup, plyoCap, pullRatio, directionBySlot: softTargetBySlot }
  const miniPlyo = miniPlyoKinds(lookup)
  const fills = new Map<string, DayFill>()
  let allExtras: Slot[] = []
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    trainingDays.forEach((day, ordinal) => {
      const dow = day.day_of_week
      const blocks = blocksForWeekBlock(layout, dow, weekBlock)
      const plyoBlock = blocks.find((b) => b.block_type === 'plyo')
      const pillar = input.pillar_levels
      const others = allExtras
      const r = fillDay({
        at: { weekBlock, dow }, target: day.minutes, env: fillEnv, otherExtras: others, miniPlyo,
        ctx: {
          beginner: isBeginner(strengthLevel),
          dayBeforeGame: isDayBeforeGame(dow, gameDays),
          // Reduziert = Spielwoche/MD-1/MD-2 (dose maintenance), nicht jeder 45-min-Tag (18.12.).
          reduced: day.dose === 'maintenance',
          pillar: {
            plyo: plyoBlock ? (pillar[plyoBlock.variant === 'upper' ? 'upper_body_plyometrics' : 'lower_body_plyometrics'] ?? 0) : 0,
            strength: pillar.strength ?? 0, mobility: pillar.mobility ?? 0, conditioning: pillar.conditioning ?? 0,
            miniPlyo: Math.max(pillar.lower_body_plyometrics ?? 0, pillar.upper_body_plyometrics ?? 0),
          },
          carriesFinisher: day.carries_conditioning_finisher,
        },
        // MD-1: nur Oberkörper leicht + Core — keine Mindestzahl an Übungen.
        ...(isDayBeforeGame(dow, gameDays) ? {} : { exerciseRange: exerciseCountRange(day.minutes, isBeginner(strengthLevel)) }),
        estimate: (fill) => {
          const selections = selectWith([...others, ...fill.extraSlots])
          const frame = frameFor(weekBlock, day, ordinal, selections, fill.extraCooldown)
          if (!frame) return { minutes: 0, exercises: 0 }
          const session = assembleTrainingDay({ layout, day, weekBlock, selections, frame, ctx, fill })
          return {
            minutes: session?.estimated_duration_minutes ?? 0,
            exercises: (session?.blocks ?? []).filter((b) => b.block_type !== 'warmup' && b.block_type !== 'cooldown')
              .reduce((n, b) => n + b.exercises.length, 0),
          }
        },
      })
      fills.set(frameKey(weekBlock, dow), r.fill)
      allExtras = [...allExtras, ...r.fill.extraSlots]
      notes.push(`Auffüllen ${weekBlock} Tag ${dow}: ${r.minutes} von ${day.minutes} min, ${r.exercises} Übungen${r.steps.length > 0 ? ` — ${r.steps.join(', ')}` : ''}`)
    })
    // Rahmen von A endgültig (B braucht die A-Rahmen für die Rotation).
    if (weekBlock === 'A') {
      const selections = selectWith(allExtras)
      trainingDays.forEach((day, ordinal) => {
        const frame = frameFor('A', day, ordinal, selections, fills.get(frameKey('A', day.day_of_week))?.extraCooldown ?? 0)
        if (frame) frames.set(frameKey('A', day.day_of_week), frame)
      })
    }
  }

  // Notes der endgültigen Auswahl (u. a. „Pool erschöpft → wiederholt“ für die Plan-Checks).
  // Woche 4 (Deload) übernimmt Woche 3 vollständig — kein eigenes Auffüllen (18.12.).
  const { selections, notes: selectNotes } = selectRun(allExtras)
  notes.push(...selectNotes)
  // Rahmen von B endgültig.
  trainingDays.forEach((day, ordinal) => {
    const key = frameKey('B', day.day_of_week)
    const frame = frameFor('B', day, ordinal, selections, fills.get(key)?.extraCooldown ?? 0)
    if (frame) frames.set(key, frame)
  })

  // ── 10. Prebuilt (Speed, Kondition, Mobility) für A und B ────────────────
  const sprintKeys = prebuiltKeysByDay(layout, 'speed', weightsFor(lookup, 'sprint_type'))
  const conditioningKeys = prebuiltKeysByDay(layout, 'conditioning', conditioningWeights)
  const weightedSlugs = new Set(allV3
    .filter((e) => e.mobility_type === 'loaded' && isWeightLoaded(equipmentSlugsOf(e.id))).map((e) => e.slug))
  const prebuilt: Record<WeekBlock, PlannedSessionLike[]> = { A: [], B: [] }
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    const { formats, notes: formatNotes } = conditioningFormatsByDay(conditioningKeys[weekBlock], weekBlock)
    notes.push(...formatNotes)
    const r = buildPrebuiltForBlock({
      layout, weekBlock, speedExercises,
      exercisesForDay: (dow) => strictPool(envForDay(dow)),
      frameExtrasForDay: (dow) => frameExtras(envForDay(dow)),
      weightedSlugs,
      levels: { sprints: input.pillar_levels.sprints ?? 0, cod: input.pillar_levels.cod ?? 0 },
      allowMaxVelocity,
      environmentId: outdoorEnvId ?? undefined,
      sportGroup: input.sport_group_name || undefined,
      // Lauf-Anker nur an einem Outdoor-Tag: der Ort steht vor den Übungen fest (18.12.).
      runAnchorForDay: (dow) => (outdoorEnvId !== null && envForDay(dow) === outdoorEnvId ? easyJog : null),
      sprintTypeByDay: sprintKeys[weekBlock],
      formatByDay: formats,
      seed: { userId: input.user_id, planCount },
      ladderWarmup: ladderWeight > 0,
      fill: {
        dosing: ctx.dosing,
        meta: { perSideSlugs: ctx.perSideSlugs ?? new Set(), footworkSlugs: ctx.footworkSlugs ?? new Set() },
        // Prophylaxe/Core der Sprint-Session lieber nicht aus den Kraft-Tagen derselben Woche.
        avoidSlugs: new Set(selections.filter((s) => s.slot.weekBlock === weekBlock && s.exercise).map((s) => s.exercise!.slug)),
      },
    })
    prebuilt[weekBlock] = r.sessions
    notes.push(...r.notes)
  }

  const { sessions: assembled, notes: assembleNotes } = assemblePlan({ layout, selections, frames, prebuilt, ctx, fills })
  // Jede Einheit trägt den Ort, aus dem ihre Übungen stammen (Speed: outdoor vom Builder).
  const sessions = assembled.map((s: any) => s.environment_id || !envForDay(s.day_of_week) ? s : { ...s, environment_id: envForDay(s.day_of_week) })
  notes.push(...assembleNotes)

  // ── 11. Ergebnis ─────────────────────────────────────────────────────────
  const weekPlanSummary = layout.placement.days.map((d) => {
    if (d.session_type !== 'training') return `- ${DAY_NAMES[d.day_of_week]}: ${d.session_type}`
    const workout = layout.workouts.find((w) => w.day_of_week === d.day_of_week)
    const blocks = workout?.blocks.map((b) => b.variant ? `${b.block_type}(${b.variant})` : b.block_type).join(', ') ?? ''
    return `- ${DAY_NAMES[d.day_of_week]}: training [${d.heavy_lower ? 'heavy lower' : 'light'}${d.carries_sprint_block ? ', sprint block' : ''}] — ${blocks}`
  }).join('\n')
  if (undosable.size > 0) {
    notes.push(`Dosierung: keine Regel für ${[...undosable].sort().join(', ')} — Rolle entfällt`)
  }
  if (previous) notes.push(`Voriger Plan: ${previous.quick ? 'schnelles Neu-Generieren' : 'regulär'}, ${Object.keys(previous.slugBySlotKey).length} Slot-Schlüssel`)
  if (notes.length > 0) console.log(`prepareGenerationV3 notes:\n  ${notes.join('\n  ')}`)

  const catalog = v3Pool(null)
  return {
    weekPlan: {
      name: 'Athletik-Woche',
      description: injuryExclusions.acute
        ? `Dein Wochenplan nach dem neuen Säulen-System. ${ACUTE_INJURY_NOTE}`
        : 'Dein Wochenplan nach dem neuen Säulen-System.',
      sessions: [],
    },
    sessionBuildInputs: [],
    weekPlanSummary,
    userContext: buildUserContext(input, input.injury_constraints ?? []),
    exerciseSlugToMeasurementType: Object.fromEntries(catalog.map((e) => [e.slug, e.measurement_type ?? 'reps'])),
    exerciseSlugToBodyRegion: Object.fromEntries(catalog.map((e) => [e.slug, e.body_region ?? ''])),
    allExerciseSlugs: catalog.map((e) => e.slug),
    environmentIds: input.environment_ids,
    pathVersion: 'v3',
    prebuiltSessions: sessions as any,
    injuryAdjusted,
    injuryConflicts,
    hypertrophyFocus: dosingGoal === 'hypertrophy',
  }
}

function uniqueBySlug(exercises: V3Exercise[]): V3Exercise[] {
  const seen = new Map<string, V3Exercise>()
  for (const e of exercises) if (!seen.has(e.slug)) seen.set(e.slug, e)
  return [...seen.values()]
}

/** Letzter Plan des Users (der neue ist noch nicht gespeichert): Alter, ob eine
 *  Session abgeschlossen ist, und slot_key/Muster → Slug seiner Block-Übungen.
 *  Drei flache Abfragen statt Embed-Filter (PostgREST-Falle: Seq-Scan). */
async function loadPreviousPlan(supabase: SupabaseClient, userId: string, now: Date): Promise<PreviousPlan | null> {
  const { data: plan, error: planError } = await supabase.from('workout_plans')
    .select('id, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (planError) throw new Error(`Failed to load previous plan: ${planError.message}`)
  if (!plan) return null

  const [{ count: completedCount, error: completedError }, { data: sessionRows, error: sessionError }] = await Promise.all([
    supabase.from('workout_sessions').select('id', { count: 'exact', head: true })
      .eq('workout_plan_id', plan.id).eq('status', 'completed'),
    supabase.from('workout_plan_sessions').select('id').eq('plan_id', plan.id),
  ])
  if (completedError) throw new Error(`Failed to load previous plan sessions: ${completedError.message}`)
  if (sessionError) throw new Error(`Failed to load previous plan templates: ${sessionError.message}`)

  let rows: PreviousRow[] = []
  const sessionIds = (sessionRows ?? []).map((r: any) => r.id as string)
  if (sessionIds.length > 0) {
    const { data: blockRows, error: blockError } = await supabase.from('workout_plan_session_blocks')
      .select('id').in('workout_plan_session_id', sessionIds)
    if (blockError) throw new Error(`Failed to load previous plan blocks: ${blockError.message}`)
    const blockIds = (blockRows ?? []).map((r: any) => r.id as string)
    if (blockIds.length > 0) {
      // Vier Wochen Vorlagen können an 1000 Zeilen heranreichen — seitenweise.
      const { data: exRows, error: exError } = await selectAll((from, to) => supabase.from('workout_plan_session_block_exercises')
        .select('slot_key, assigned_pattern, pattern_emphasis, exercises(slug)').in('workout_plan_session_block_id', blockIds).order('id').range(from, to))
      if (exError) throw new Error(`Failed to load previous plan exercises: ${exError.message}`)
      rows = (exRows ?? []).map((r: any) => ({
        slot_key: r.slot_key ?? null,
        assigned_pattern: r.assigned_pattern ?? null,
        pattern_emphasis: r.pattern_emphasis ?? null,
        slug: (r.exercises as { slug?: string } | null)?.slug ?? null,
      }))
    }
  }
  return buildPreviousPlan({ created_at: plan.created_at, hasCompletedSession: (completedCount ?? 0) > 0 }, rows, now)
}
