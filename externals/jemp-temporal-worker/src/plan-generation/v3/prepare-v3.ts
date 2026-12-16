// Generator v3: Vorbereitung (Spec §5). Lädt alle Daten und setzt die pure
// v3-Bausteine zu einem 4-Wochen-Plan zusammen. Alle Sessions reisen als
// prebuiltSessions, sessionBuildInputs bleibt leer (kein LLM).
// Das Laden ist bewusst aus prepare-v2 kopiert, nicht herausgelöst (Ruling
// Task 15): v2 wird nach dem Umstieg gelöscht (Spec §10.7).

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
import { makeExerciseFilter, makeSportGate, usableEquipmentIds, type ExerciseFilterMaps } from '../v2/exercise-filter'
import { ACUTE_INJURY_NOTE, buildUserContext, MEASURED_SPRINT_MAX_AGE_DAYS, type PlanGenerationInputV2 } from '../v2/prepare-v2'
import type { PlannedSessionLike } from '../v2/build-speed-session'
import { DIMENSION_KEYS, resolvePriorities, weightsFor } from './priorities'
import { allocateQuota, spreadQuota } from './quota'
import { buildSlots } from './slots'
import { loadClassOf } from './load-class'
import { selectPlan, type PreviousPlan } from './select'
import { buildFrame } from './frame'
import { buildPrebuiltForBlock, conditioningWeightsFromPriorities, prebuiltKeysByDay } from './prebuilt'
import { assemblePlan, frameKey, type AssembleContext, type FrameSelections } from './assemble'
import { blockForRole } from './data-check'
import { exerciseFamily } from '../v2/week-variation'
import type { AccessoryFocus, ExerciseRole, PowerType, PriorityDimension, PriorityRow, Slot, V3Exercise, WeekBlock } from './types'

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
      for (const [slotKey, key] of spreadQuota(of, allocateQuota(weights, of.length), weights)) target.set(slotKey, key)
    }
    spread(quotaBySlot, dimSlots)
    spread(softTargetBySlot, slots.filter((s) => s.softDimension === dimension))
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
  const [{ data: exerciseRows, error: exerciseError }, { data: exerciseEnvRows }, { data: exerciseEquipRows }, { data: environmentRows }, { data: exerciseContraindicationRows, error: exerciseContraindicationsError }] = await Promise.all([
    supabase.from('exercises').select('id, slug, name, body_region, dominant_region, strength_pattern, plyo_type, plyo_slot, plyo_direction, isometric_type, family, one_rm_metric_id, load_adds_bodyweight, dosing_override, core_type, sprint_type, covered_patterns, laterality, min_level, max_level, intensity_score, measurement_type, exercise_type, mobility_type, movement_type, is_explosive, is_sport_specific, roles, heavy_ok, focus, role_max_level, power_type, categories(id, slug)').eq('is_live', true),
    supabase.from('exercise_environments').select('exercise_id, environment_id'),
    supabase.from('exercise_equipments').select('exercise_id, equipment_id'),
    supabase.from('environments').select('id, slug'),
    supabase.from('exercise_contraindications').select('exercise_id, contraindication_tags(slug)'),
  ])
  if (exerciseError) throw new Error(`Failed to load exercises: ${exerciseError.message}`)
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
    supabase.from('exercise_regions').select('exercise_id, region, role'),
    // Legacy-Blocktags: v3 wählt nicht darüber, aber die wiederverwendeten
    // v2-Bausteine (isCnsMicroDoseExercise für COD-Drills, Mobility-Builder,
    // Speed-Warm-up) lesen sie noch — ohne sie wiche das Prebuilt von v2 ab.
    supabase.from('exercise_blocks').select('exercise_id, block_types(slug)'),
  ])

  const [{ count: planCountRaw }, { data: sportGroupRows }, { data: priorityRows, error: priorityError }] = await Promise.all([
    supabase.from('workout_plans').select('id', { count: 'exact', head: true }).eq('user_id', input.user_id),
    supabase.from('exercise_sport_groups').select('exercise_id, sport_group'),
    supabase.from('sport_priorities').select('athletic_group, sport_id, dimension, key, weight'),
  ])
  // Ohne Prioritäten gälte überall Gewicht 1 — ein Ladefehler darf nicht so aussehen.
  if (priorityError) throw new Error(`Failed to load sport priorities: ${priorityError.message}`)
  const sportGroupsByExercise = new Map<string, Set<string>>()
  for (const r of sportGroupRows ?? []) {
    if (!sportGroupsByExercise.has(r.exercise_id)) sportGroupsByExercise.set(r.exercise_id, new Set())
    sportGroupsByExercise.get(r.exercise_id)!.add(r.sport_group)
  }
  const sportGate = makeSportGate(sportGroupsByExercise, input.sport_group_name || undefined)
  // Wie v2: Anzahl bisheriger Pläne (der neue ist noch nicht gespeichert).
  const planCount = planCountRaw ?? 0
  const priority = resolvePriorities((priorityRows ?? []) as PriorityRow[], input.athletic_group, input.sport_id)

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
  const equipByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEquipRows ?? []) {
    if (!equipByExercise.has(r.exercise_id)) equipByExercise.set(r.exercise_id, new Set())
    equipByExercise.get(r.exercise_id)!.add(r.equipment_id)
  }
  const { data: equipmentRows, error: equipmentError } = await supabase.from('equipments').select('id, slug')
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
    envByExercise, equipByExercise,
    userEnvs: new Set(input.environment_ids),
    userEquip: new Set(input.equipment_ids),
    equipmentEnvs: new Map((input.equipment_environments ?? []).map((ee) => [ee.equipment_id, new Set(ee.environment_ids)])),
    levelByCategoryId: new Map<string, number>(input.category_levels.map((cl: { category_id: string; level_score: number }) => [cl.category_id, cl.level_score])),
    hasLevelData: input.category_levels.length > 0,
  }

  // Verletzungen: einmal auf die Rows, vor jeder Ableitung (wie v2).
  const injuryExclusions = buildInjuryExclusions(input.injury_constraints ?? [], tagsByExercise)
  const allowedRows = filterRowsByInjury(exerciseRows ?? [], injuryExclusions)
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
      preferred: !!input.sport_group_name && (sportGroupsByExercise.get(row.id)?.has(input.sport_group_name) ?? false),
      light_only: injuryExclusions.lightOnlyIds.has(row.id),
      roles: (row.roles ?? []) as ExerciseRole[],
      heavy_ok: row.heavy_ok ?? false,
      focus: (row.focus ?? null) as AccessoryFocus | null,
      role_max_level: row.role_max_level ?? null,
      power_type: (row.power_type ?? null) as PowerType | null,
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
  const visibleRows = allowedRows.filter(sportGate)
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
  const poolForDay = (dow: number) => v3Pool(dayEnvById.get(dow) ?? null)

  const outdoorEnvId = (environmentRows ?? []).find((e) => e.slug === 'outdoor')?.id ?? null
  const speedExercises = outdoorEnvId ? strictPool(outdoorEnvId) : strictPool(null)
  const easyJog = speedExercises.find((e) => e.slug === 'easy_jog') ?? null
  const userHasOutdoor = outdoorEnvId !== null && input.environment_ids.includes(outdoorEnvId)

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
  const slots = buildSlots(layout)
  const { quotaBySlot, planeTargetBySlot, softTargetBySlot } = quotasForSlots(slots, lookup)
  const fallbackOrder = (d: PriorityDimension) => fallbackOrderOf(weightsFor(lookup, d))

  // ── 6. Auswahl ───────────────────────────────────────────────────────────
  const { selections, notes: selectNotes } = selectPlan({
    slots, quotaBySlot, fallbackOrder, poolForDay, planeTargetBySlot, softTargetBySlot,
    userId: input.user_id, planCount, previous,
  })
  notes.push(...selectNotes)

  // ── 7. Rahmen je Trainingstag × A/B ──────────────────────────────────────
  const trainingDays = layout.placement.days
    .filter((d) => d.session_type === 'training')
    .sort((a, b) => a.day_of_week - b.day_of_week)
  const frames = new Map<string, FrameSelections>()
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    trainingDays.forEach((day, ordinal) => {
      const workout = layout.workouts.find((w) => w.day_of_week === day.day_of_week)
      if (!workout) return
      // B rotiert gegen den Rahmen desselben Tages in A.
      const fromA = frames.get(frameKey('A', day.day_of_week))
      const usedInA = new Set(weekBlock === 'B' && fromA
        ? [...fromA.warmup, ...fromA.cooldown].filter((s) => s.exercise).map((s) => exerciseFamily(s.exercise!.slug))
        : [])
      frames.set(frameKey(weekBlock, day.day_of_week), buildFrame({
        workout, day, weekBlock, pool: poolForDay(day.day_of_week), usedInA,
        seed: { userId: input.user_id, planCount },
        // COD-Mikro-Dosis wie v2 codMicroCnsPool: Fokus ≥ 2, kein Speed-Tag, erste zwei Sessions.
        codNarrow: (input.pillar_levels.cod ?? 0) >= 2 && !hasSpeedDay && ordinal < 2,
      }))
    })
  }

  // ── 8. Prebuilt (Speed, Kondition, Mobility) für A und B ─────────────────
  const sprintKeys = prebuiltKeysByDay(layout, 'speed', weightsFor(lookup, 'sprint_type'))
  const conditioningWeights = weightsFor(lookup, 'conditioning_format')
  const conditioningKeys = prebuiltKeysByDay(layout, 'conditioning', conditioningWeights)
  const allV3 = uniqueBySlug([...v3Pool(null), ...[...dayEnvById.values()].flatMap((env) => v3Pool(env)), ...speedExercises])
  const weightedSlugs = new Set(allV3
    .filter((e) => e.mobility_type === 'loaded' && isWeightLoaded(equipmentSlugsOf(e.id))).map((e) => e.slug))
  const prebuilt: Record<WeekBlock, PlannedSessionLike[]> = { A: [], B: [] }
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    const { formats, notes: formatNotes } = conditioningFormatsByDay(conditioningKeys[weekBlock], weekBlock)
    notes.push(...formatNotes)
    const r = buildPrebuiltForBlock({
      layout, weekBlock, speedExercises,
      exercisesForDay: (dow) => strictPool(dayEnvById.get(dow) ?? null),
      frameExtrasForDay: (dow) => frameExtras(dayEnvById.get(dow) ?? null),
      weightedSlugs,
      levels: { sprints: input.pillar_levels.sprints ?? 0, cod: input.pillar_levels.cod ?? 0 },
      allowMaxVelocity,
      environmentId: outdoorEnvId ?? undefined,
      sportGroup: input.sport_group_name || undefined,
      runAnchorForDay: (dow) => {
        const dayEnvIsOutdoor = dayEnvById.get(dow) === outdoorEnvId && outdoorEnvId !== null
        return (dayEnvIsOutdoor || userHasOutdoor) ? easyJog : null
      },
      sprintTypeByDay: sprintKeys[weekBlock],
      formatByDay: formats,
      seed: { userId: input.user_id, planCount },
    })
    prebuilt[weekBlock] = r.sessions
    notes.push(...r.notes)
  }

  // ── 9. Zusammensetzen ────────────────────────────────────────────────────
  // Finisher-Pool: nur Übungen, die an allen Finisher-Tagen machbar sind.
  const finisherDays = trainingDays.filter((d) => d.carries_conditioning_finisher).map((d) => d.day_of_week)
  const finisherPool = finisherDays.length === 0
    ? conditioningPoolSlugs(strictPool(null))
    : finisherDays.map((dow) => conditioningPoolSlugs(strictPool(dayEnvById.get(dow) ?? null)))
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
    finisherFormat: pickFinisherFormat(conditioningWeightsFromPriorities(conditioningWeights)),
    planCount,
  }
  const { sessions, notes: assembleNotes } = assemblePlan({ layout, selections, frames, prebuilt, ctx })
  notes.push(...assembleNotes)

  // ── 10. Ergebnis ─────────────────────────────────────────────────────────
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
      const { data: exRows, error: exError } = await supabase.from('workout_plan_session_block_exercises')
        .select('slot_key, assigned_pattern, pattern_emphasis, exercises(slug)').in('workout_plan_session_block_id', blockIds)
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
