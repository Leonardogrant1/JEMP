// v2 preparation: builds the deterministic week layout, prebuilds
// speed/mobility/conditioning sessions, and packages per-training-day
// contexts for runSessionV2. IO lives here; the logic modules stay pure.

import { equipmentGroupsByExercise } from '../equipment-groups'
import type { SupabaseClient } from '@supabase/supabase-js'
import type OpenAI from 'openai'
import { buildWeekLayout, type PillarLevels, type WeekLayout } from '../week-layout'
import type { PrepareResult, SessionBuildInput } from '../generate-plan'
import type { PlanGenerationInput } from '../types'
import { buildLoadInputs } from './load'
import { LIGHT_ADDITION_MIN_MINUTES } from '../week-layout-constants'
import { buildBlockPools, filterHeavyBlockPools, isCnsMicroDoseExercise, isLoadable, isOvercomingIsometric, isWeightLoaded, fillsStrengthSlot, strengthHalf, needsCnsMicroDose, reservedHeavySlugs, withoutReserved, patternSlugWindow, pickPlanePin, preDropEmptyPools, rotatedPoolWindow, rotateSlugs, strengthPatternPools, type V2Exercise } from './pool'
import { makePlaneCounter, pickPlaneEmphasis, resolvePlaneWeights, toPatternFamily, type PatternFamily, type PlaneWeights } from './plane-emphasis'
import { buildInjuryExclusions, filterRowsByInjury, computeInjuryAdjusted, detectPriorityConflicts, type InjuryConstraintInput } from './injury-constraints'

/** Füller-Fenster-Offset (QA 11.10., nachgeschärft 18.10.): planCount allein
 *  ließ alle Sessions einer Woche dasselbe Fenster sehen. Der erste Fix
 *  (+dayOfWeek) reichte nicht: das Regionen-Round-Robin in rotatedPoolWindow
 *  wählt bei Offset-Deltas < Fenstergröße nur andere RING-Positionen, aber
 *  dieselbe SCHICHT pro Region — leo2-Befund: seated_calf_raise 3×/Woche
 *  trotz Tages-Offset. Jetzt: ORDINAL der Trainings-Session (0..n-1, lückenlos
 *  — dayOfWeek wäre sparsam und ließe Schichten kollidieren) × Fenstergröße 4,
 *  damit jede Session der Woche eine andere Übungs-Schicht pro Region sieht;
 *  Plan-Stride 29 (> max. Session-Anteil 4×6) hält Folgepläne versetzt. */
export function fillerWindowOffset(planCount: number, sessionOrdinal: number): number {
  return planCount * 29 + sessionOrdinal * 4
}

/** COD-Mikro-Dosis (QA 18.10.): COD-Fokus (Level >= 2) ohne Speed-Tag
 *  verschwand lautlos — COD-Arbeit lebt nur in Speed-Sessions. Jetzt wird die
 *  CNS-Mikro-Dosis der ersten beiden Trainings-Sessions auf COD-Drills
 *  (Carioca & Co.) verengt; der Validator erzwingt damit einen COD-Drill im
 *  Warmup. Tage ohne qualifizierte COD-Drills behalten den vollen Pool
 *  (Datenloch erzwingt nie Leere). */
export function codMicroCnsPool(
  fullCnsSlugs: string[], codCnsSlugs: string[],
  codLevel: number, hasSpeedSession: boolean, sessionOrdinal: number,
): string[] {
  if (codLevel < 2 || hasSpeedSession || sessionOrdinal >= 2) return fullCnsSlugs
  return codCnsSlugs.length > 0 ? codCnsSlugs : fullCnsSlugs
}

/** Ebenen-Entscheidung pro Pattern-Vorkommen (Spec 2026-10-11 §4) — pure,
 *  damit die Verdrahtung testbar ist (Final-Review-Fix): heavy nimmt am
 *  Zyklus nicht teil (konsumiert den Wochen-Zähler NICHT), sagittal oder
 *  leerer Ebenen-Pool degradieren zum heutigen Verhalten. Der Pin rotiert
 *  mit der Zyklusposition (QA 11.10.): zwei gleiche Muster in einer Woche
 *  pinnen verschiedene Übungen. */
export function planeFocusForPattern(
  pattern: string,
  emphasis: 'heavy' | 'normal',
  planeWeights: Record<PatternFamily, PlaneWeights>,
  nextPlanePosition: (family: PatternFamily) => number,
  pool: V2Exercise[],
): { planePin: string | null; planeFocus?: 'frontal' | 'transverse' } {
  if (emphasis !== 'normal') return { planePin: null }
  const family = toPatternFamily(pattern)
  const position = nextPlanePosition(family)
  const plane = pickPlaneEmphasis(planeWeights[family], position)
  if (plane === 'sagittal') return { planePin: null }
  const planePin = pickPlanePin(pool, plane, position)
  return planePin ? { planePin, planeFocus: plane } : { planePin: null }
}
import { buildSpeedSession, type PlannedSessionLike } from './build-speed-session'
import { buildMobilitySession, buildConditioningSession, conditioningPoolSlugs } from './build-simple-sessions'
import { pickFinisherFormat, pickSessionFormat, resolveConditioningWeights } from './conditioning-format'
import type { V2SessionContext } from './run-session-v2'
import { dosableInBlock } from './apply-dosing'
import { mobilityMetaFor } from './frame-mobility'
import type { DosingExercise, DosingGoal, DosingRule } from './dosing'

export const MEASURED_SPRINT_MAX_AGE_DAYS = 120
const SPRINT_METRIC_SLUGS = ['10m_sprint_time', '30m_sprint_time', '10m_sprint_flying_time']

/** §6.5: only wizard-written levels activate the v2 path — translated legacy rankings never do. */
export function shouldUseV2(rows: Array<{ set_by_wizard: boolean }>): boolean {
  return rows.some((r) => r.set_by_wizard)
}

import { inSportGroups, makeExerciseFilter, makeSportGate, warnMissingEnvironments, type ExerciseFilterMaps } from './exercise-filter'
import { selectAll } from '../select-all'
import { dayFamily } from '../v3/family'
import { defaultEnvironmentId, environmentForDay } from '../day-environment'
export { makeExerciseFilter, makeSportGate, type ExerciseFilterMaps }

export type PlanGenerationInputV2 = PlanGenerationInput & {
  user_id: string
  pillar_levels: PillarLevels
  sprints_covered_by_club: boolean
  sprint_distance: 'under_20m' | '20_40m' | 'over_40m' | null
  day_minutes?: Array<{ day_of_week: number; minutes: number }>
  injury_constraints?: InjuryConstraintInput[]
  injury_extraction_status?: 'pending' | 'confirmed' | 'failed'
  /** Trainingsziel aus user_profiles.training_focus (Spec 2026-12-01) —
   *  wählt die zielspezifischen Dosierungsregeln. Fehlt = strength. */
  training_focus?: DosingGoal
}

/** Validates the preferred_day_durations JSONB from the profile — malformed
 *  input (bad days, non-positive minutes, wrong shape) yields undefined so the
 *  engine falls back to the global duration (phase 3b, review focus 5). */
export function parseDayDurations(raw: unknown): Array<{ day_of_week: number; minutes: number }> | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const parsed: Array<{ day_of_week: number; minutes: number }> = []
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) return undefined
    const { day_of_week, minutes } = entry as any
    if (!Number.isInteger(day_of_week) || day_of_week < 1 || day_of_week > 7) return undefined
    if (!Number.isInteger(minutes) || minutes <= 0) return undefined
    parsed.push({ day_of_week, minutes })
  }
  return parsed
}

const DAY_NAMES: Record<number, string> = {
  1: 'Montag', 2: 'Dienstag', 3: 'Mittwoch', 4: 'Donnerstag', 5: 'Freitag', 6: 'Samstag', 7: 'Sonntag',
}

/** Verletzungs-Hinweis (Task 6): exakter Wortlaut aus dem Plan — an den
 *  Wochenplan angehängt, wenn mind. ein aktiver Constraint "acute" ist. */
export const ACUTE_INJURY_NOTE = 'Hinweis: Du hast eine akute Verletzung angegeben — kläre die Belastung mit Arzt oder Physio.'

export type UserContextInput = Pick<PlanGenerationInputV2, 'sport_slug' | 'load_profile' | 'schedule_notes' | 'injury_extraction_status'>

/** Pure Extraktion aus dem bisherigen Inline-Array (Task 6): bei bestätigter
 *  Verletzungs-Extraktion (injury_extraction_status === 'confirmed') ersetzt
 *  eine strukturierte constraints-Zeile die freie user_notes-Zeile — eine
 *  LLM-lesbare Freitext-Zeile zu akuten Verletzungen wäre genau die Lücke,
 *  die der Enum-Constrained-Decoding-Schutz (Task 6 Strip-Pass) schließen
 *  soll. Leere Tag-Listen (beide Modi) lassen die ganze Zeile entfallen.
 *  Status pending/failed: Status quo (user_notes wie bisher, keine Zeile). */
export function buildUserContext(
  input: UserContextInput,
  constraints: InjuryConstraintInput[],
): string {
  const confirmed = input.injury_extraction_status === 'confirmed'
  const blockTags = confirmed
    ? [...new Set(constraints.filter((c) => c.mode === 'block').map((c) => c.tag_slug))].sort()
    : []
  const lightTags = confirmed
    ? [...new Set(constraints.filter((c) => c.mode === 'light_only').map((c) => c.tag_slug))].sort()
    : []
  const constraintsLine = confirmed && (blockTags.length > 0 || lightTags.length > 0)
    ? `injury_constraints: block=[${blockTags.join(',')}] light_only=[${lightTags.join(',')}]`
    : null
  return [
    `sport: ${input.sport_slug}`,
    `load_profile: ${input.load_profile}`,
    !confirmed && input.schedule_notes ? `user_notes: ${input.schedule_notes}` : null,
    constraintsLine,
  ].filter(Boolean).join('\n')
}

export async function prepareGenerationV2(
  input: PlanGenerationInputV2,
  supabase: SupabaseClient,
  _openai: OpenAI,
): Promise<PrepareResult> {
  const notes: string[] = []

  // ── 1. Exercises incl. v2 metadata, filtered for the user ────────────────
  // Katalog-Tabellen seitenweise (selectAll): über 1000 Zeilen schnitte PostgREST still ab.
  const [{ data: exerciseRows }, { data: exerciseEnvRows, error: exerciseEnvError }, { data: exerciseEquipRows }, { data: exerciseBlockRows }, { data: environmentRows }, { data: exerciseContraindicationRows, error: exerciseContraindicationsError }] = await Promise.all([
    selectAll((from, to) => supabase.from('exercises').select('id, slug, name, body_region, dominant_region, strength_pattern, plyo_type, plyo_slot, plyo_direction, isometric_type, family, one_rm_metric_id, load_adds_bodyweight, dosing_override, core_type, sprint_type, covered_patterns, laterality, min_level, max_level, intensity_score, measurement_type, exercise_type, mobility_type, movement_type, is_explosive, is_sport_specific, categories(id, slug)').eq('is_live', true).order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_environments').select('exercise_id, environment_id').order('exercise_id').order('environment_id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_equipments').select('exercise_id, equipment_id, requirement_group').order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_blocks').select('exercise_id, block_types(slug)').order('id').range(from, to)),
    supabase.from('environments').select('id, slug'),
    selectAll((from, to) => supabase.from('exercise_contraindications').select('exercise_id, contraindication_tags(slug)').order('exercise_id').order('contraindication_tag_id').range(from, to)),
  ])
  // Ohne Ort gilt eine Übung als nirgends erlaubt — ein Ladefehler sperrte sonst den ganzen Katalog.
  if (exerciseEnvError) throw new Error(`Failed to load exercise environments: ${exerciseEnvError.message}`)
  // Safety-critical: a DB error on exercise_contraindications must not
  // be indistinguishable from "no contraindications" (fail-open risk).
  if (exerciseContraindicationsError) {
    throw new Error(`Failed to load exercise contraindications: ${exerciseContraindicationsError.message}`)
  }
  // Verletzungs-Constraints (Task 4): Tags je Übung, für buildInjuryExclusions
  // im Aufrufer (Task 5+). null-Tag (Join-Lücke) fällt defensiv raus.
  const tagsByExercise = new Map<string, Set<string>>()
  for (const r of exerciseContraindicationRows ?? []) {
    const slug = (r.contraindication_tags as { slug?: string } | null)?.slug
    if (!slug) continue
    if (!tagsByExercise.has(r.exercise_id)) tagsByExercise.set(r.exercise_id, new Set())
    tagsByExercise.get(r.exercise_id)!.add(slug)
  }
  // exercise_regions (10.10.): betroffene Regionen inkl. primary/secondary —
  // eigener Call, damit der destrukturierte Promise.all-Block lesbar bleibt.
  const { data: exerciseRegionRows } = await selectAll((from, to) => supabase.from('exercise_regions').select('exercise_id, region, role').order('exercise_id').order('region').range(from, to))

  // Conditioning-Formate (Spec 2026-10-10 §3): Gewichte je Sportgruppe + Plan-
  // Zähler für die deterministische Format-Rotation. null-Count → 0 (erster Plan).
  const [{ data: weightRows }, { count: planCountRaw }, { data: sportGroupRows }, { data: planeRows }] = await Promise.all([
    supabase.from('sport_conditioning_weights').select('group_name, format, weight'),
    supabase.from('workout_plans').select('id', { count: 'exact', head: true }).eq('user_id', input.user_id),
    selectAll((from, to) => supabase.from('exercise_sport_groups').select('exercise_id, sport_group').order('exercise_id').order('sport_group').range(from, to)),
    supabase.from('sport_plane_weights').select('group_name, pattern, plane, weight'),
  ])
  // Gate + Präferenz (QA 10.10.): is_sport_specific=true → nur für zugeordnete
  // Gruppen sichtbar; is_sport_specific=false + Zeile → für die Gruppe bevorzugt.
  const sportGroupsByExercise = new Map<string, Set<string>>()
  for (const r of sportGroupRows ?? []) {
    if (!sportGroupsByExercise.has(r.exercise_id)) sportGroupsByExercise.set(r.exercise_id, new Set())
    sportGroupsByExercise.get(r.exercise_id)!.add(r.sport_group)
  }
  const sportGate = makeSportGate(sportGroupsByExercise, input.sport_group_name || undefined, input.athletic_group)
  const conditioningWeights = resolveConditioningWeights(weightRows ?? [], input.sport_group_name || undefined)
  const priorPlans = planCountRaw ?? 0
  const sessionFormat = pickSessionFormat(conditioningWeights, priorPlans)
  const finisherFormat = pickFinisherFormat(conditioningWeights)
  // Bewegungsebenen (Spec 2026-10-11): Gewichte je Muster-Familie + Zyklus-
  // Zähler über die ganze Woche. Fehlende Tabelle/Gruppe → DEFAULT (kein Fokus).
  const planeWeights = resolvePlaneWeights(planeRows ?? [], input.sport_group_name || undefined)

  // Dosierungsregeln + Abschluss-Historie (Spec 2026-12-01). Ein Ladefehler
  // darf nie wie "keine Regeln"/"keine Historie" aussehen — ohne Regeln gäbe
  // es keine Dosierung, ohne Historie stünde jede Übung still auf Stufe 1.
  const [{ data: dosingRuleRows, error: dosingRulesError }, { data: historyRows, error: historyError }] = await Promise.all([
    supabase.from('dosing_rules').select('block_type, goal, slot, stufe, unit, sets, reps_min, reps_max, seconds, rest_seconds'),
    supabase.rpc('fn_exercise_dosing_history', { p_user_id: input.user_id }),
  ])
  if (dosingRulesError) throw new Error(`Failed to load dosing rules: ${dosingRulesError.message}`)
  if (historyError) throw new Error(`Failed to load exercise dosing history: ${historyError.message}`)
  // Lasten aus dem Code (03.12.): letztes Gewicht je Übung, 1RM-Metriken und
  // Körpergewicht. Ein Ladefehler darf nie wie „noch nichts geloggt" aussehen.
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
  // Daten-Gate: eine Übung ohne Regel für ihren Block kommt gar nicht erst in
  // den Pool (z. B. Halte-Übung im Kraftblock). Jede Lücke landet in den Notes.
  const undosable = new Set<string>()
  const dosable = (e: V2Exercise, blockType: string): boolean => {
    if (dosableInBlock(dosingMeta(e), blockType, { goal: dosingGoal, rules: dosingRules })) return true
    undosable.add(`${e.slug}@${blockType}`)
    return false
  }
  const nextPlanePosition = makePlaneCounter(priorPlans)

  const envByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEnvRows ?? []) {
    if (!envByExercise.has(r.exercise_id)) envByExercise.set(r.exercise_id, new Set())
    envByExercise.get(r.exercise_id)!.add(r.environment_id)
  }
  warnMissingEnvironments(exerciseRows ?? [], envByExercise, 'v2')
  const equipByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEquipRows ?? []) {
    if (!equipByExercise.has(r.exercise_id)) equipByExercise.set(r.exercise_id, new Set())
    equipByExercise.get(r.exercise_id)!.add(r.equipment_id)
  }
  // Beladbarkeit (01.12.): Equipment-Slugs je Übung → isLoadable. Ein
  // Ladefehler würde jede Übung zur Körpergewichtsübung machen — darum hart.
  const { data: equipmentRows, error: equipmentError } = await supabase.from('equipments').select('id, slug, always_available')
  if (equipmentError) throw new Error(`Failed to load equipments: ${equipmentError.message}`)
  const equipmentSlugById = new Map((equipmentRows ?? []).map((r: any) => [r.id as string, r.slug as string]))
  const equipmentSlugsOf = (exerciseId: string): string[] =>
    [...(equipByExercise.get(exerciseId) ?? [])].map((id) => equipmentSlugById.get(id) ?? '')
  const isBodyweightOnly = (exerciseId: string): boolean =>
    !isLoadable([...(equipByExercise.get(exerciseId) ?? [])].map((id) => equipmentSlugById.get(id) ?? ''))
  const regionsByExercise = new Map<string, Array<{ region: string; role: string }>>()
  for (const r of exerciseRegionRows ?? []) {
    if (!regionsByExercise.has(r.exercise_id)) regionsByExercise.set(r.exercise_id, [])
    regionsByExercise.get(r.exercise_id)!.push({ region: r.region, role: r.role })
  }
  // Legacy block_type-Tags (warmup/cooldown-Eignung für Mobility, QA 09.10.)
  const blocksByExercise = new Map<string, string[]>()
  for (const r of exerciseBlockRows ?? []) {
    const slug = (r.block_types as { slug?: string } | null)?.slug
    if (!slug) continue
    if (!blocksByExercise.has(r.exercise_id)) blocksByExercise.set(r.exercise_id, [])
    blocksByExercise.get(r.exercise_id)!.push(slug)
  }
  // Lean v2 re-implementation of the legacy equipment/env/level filter —
  // deliberate duplication so the legacy closure stays untouched (plan ruling).
  const filterMaps: ExerciseFilterMaps = {
    envByExercise, equipByExercise, equipGroupsByExercise: equipmentGroupsByExercise(exerciseEquipRows ?? []),
    alwaysAvailableEquip: new Set((equipmentRows ?? []).filter((r: any) => r.always_available).map((r: any) => r.id as string)),
    userEnvs: new Set(input.environment_ids),
    userEquip: new Set(input.equipment_ids),
    equipmentEnvs: new Map((input.equipment_environments ?? []).map((ee) => [ee.equipment_id, new Set(ee.environment_ids)])),
    levelByCategoryId: new Map<string, number>(input.category_levels.map((cl: { category_id: string; level_score: number }) => [cl.category_id, cl.level_score])),
    hasLevelData: input.category_levels.length > 0,
  }

  // Verletzungs-Constraints (Task 5 Chokepoint): EINMAL auf exerciseRows
  // angewandt, bevor irgendeine Ableitung (Basis-Pool, Env-Cache, Speed-Pool,
  // slugsForEnv) daraus entsteht — eine blockierte Übung kann dadurch in
  // KEINER der vier Ableitungen mehr auftauchen. light_only bleibt in den
  // Rows (Heavy-Ausschluss macht patternSlugWindow/buildBlockPools weiter unten).
  const injuryExclusions = buildInjuryExclusions(input.injury_constraints ?? [], tagsByExercise)
  const allowedRows = filterRowsByInjury(exerciseRows ?? [], injuryExclusions)
  // Sichtbarkeit (Task 7, Spec §5): einmal hier berechnet, vor/nach dem
  // Chokepoint-Filter — reist über PrepareResult → savePlan auf
  // workout_plans, damit die App ohne erneute Exclusion-Berechnung zeigen
  // kann, dass/warum der Plan angepasst wurde.
  const injuryAdjusted = computeInjuryAdjusted(injuryExclusions, exerciseRows ?? [])
  const injuryConflicts = detectPriorityConflicts(exerciseRows ?? [], allowedRows, input.pillar_levels)
  // T5↔T6-Ruling (Pre-Flight): die Exclusion-Sets tragen IDs, der Worker-
  // Strip-Pass (Task 6, stripForbiddenExercises) braucht SLUGS — einmalig aus
  // den rohen Rows abgeleitet, solange sie noch in Scope sind (vor jeder der
  // vier Pool-Ableitungen), damit auch Rows, die anderswo schon rausfallen,
  // ihren Slug für die Session-Note liefern.
  const forbiddenSlugs = [...new Set(
    (exerciseRows ?? []).filter((r: any) => injuryExclusions.blockedIds.has(r.id)).map((r: any) => r.slug as string),
  )]
  // Finding 3 (Review 01.11.): dasselbe Threading wie forbiddenSlugs, aber für
  // Modus light_only — treibt capLightOnlyIntensity (deterministische
  // Intensitäts-Kappung in runSessionV2, Spec §3).
  const lightOnlySlugs = [...new Set(
    (exerciseRows ?? []).filter((r: any) => injuryExclusions.lightOnlyIds.has(r.id)).map((r: any) => r.slug as string),
  )]
  // Sichtbarkeit (Spec „Risiken"): ein stark reduzierter Pool (>30% der
  // Basis-Rows durch Constraints raus) bekommt dieselbe Note-Behandlung wie
  // die Layout-Notes — der Generator kann trotzdem weiterlaufen (Blocks
  // entfallen höchstens über die bestehende "Anforderung entfällt"-Logik).
  if ((exerciseRows ?? []).length > 0 && allowedRows.length < (exerciseRows ?? []).length * 0.7) {
    const total = (exerciseRows ?? []).length
    const filteredOut = total - allowedRows.length
    notes.push(`Verletzungs-Constraints filtern ${filteredOut} von ${total} Übungen — Pool stark reduziert`)
  }

  const toV2 = (row: any): V2Exercise => ({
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
  })

  const exercises: V2Exercise[] = allowedRows.filter(sportGate).filter(makeExerciseFilter(filterMaps, null)).map(toV2)

  // Tages-Umgebungen (Lückenschluss 08.10.): hat ein Tag eine feste Umgebung,
  // zählen nur dort erlaubte Übungen und dort verfügbares Equipment.
  const dayEnvById = new Map((input.day_environments ?? []).map((de) => [de.day_of_week, de.environment_id]))
  // Ort je Tag (18.12.): erst der Ort, dann die Übungen — auch ohne festen Tages-Ort.
  // Vorher zog ein solcher Tag aus allen Orten, und save-plan schrieb den ersten Ort dran.
  const envForDay = environmentForDay(dayEnvById, defaultEnvironmentId(filterMaps, allowedRows.filter(sportGate), equipmentSlugById))
  const byEnvCache = new Map<string, V2Exercise[]>()
  const exercisesForDay = (dayOfWeek: number): V2Exercise[] => {
    const envId = envForDay(dayOfWeek)
    if (!envId) return exercises
    if (!byEnvCache.has(envId)) {
      byEnvCache.set(envId, allowedRows.filter(sportGate).filter(makeExerciseFilter(filterMaps, envId)).map(toV2))
    }
    return byEnvCache.get(envId)!
  }
  // Rahmen-Übungen (02.12.): über ihrem Höchstlevel und damit als Hauptübung
  // zu leicht, im Warm-up, Cooldown und Mobility-Einstieg aber erlaubt.
  // Mindestlevel, Equipment und Umgebung gelten unverändert.
  const frameCache = new Map<string, V2Exercise[]>()
  const frameExtrasForDay = (dayOfWeek: number): V2Exercise[] => {
    const envId = envForDay(dayOfWeek)
    const key = envId ?? '*'
    if (!frameCache.has(key)) {
      const strict = makeExerciseFilter(filterMaps, envId)
      const relaxed = makeExerciseFilter(filterMaps, envId, { ignoreMaxLevel: true })
      frameCache.set(key, allowedRows.filter(sportGate).filter((r: any) => relaxed(r) && !strict(r))
        .map((r: any) => ({ ...toV2(r), above_max_level: true })))
    }
    return frameCache.get(key)!
  }

  // Sprint-Env-Fix (09.10.): Sprinten braucht nur freie Fläche — die Speed-
  // Session zieht IMMER aus dem Outdoor-Pool, unabhängig von den gewählten
  // Umgebungen. Level-Gate und ortsgebundenes Equipment filtern weiter (Sleds
  // bleiben im Gym), Bodyweight-Sprints sind für jeden User sichtbar.
  const outdoorEnvId = (environmentRows ?? []).find((e) => e.slug === 'outdoor')?.id ?? null
  const speedExercises: V2Exercise[] = outdoorEnvId
    ? allowedRows.filter(sportGate).filter(makeExerciseFilter(filterMaps, outdoorEnvId)).map(toV2)
    : exercises
  // Extensiv-Lauf-Anker (Spec §1.1): easy_jog lebt in der sprints-Kategorie und
  // wird wie im Speed-Builder direkt geholt, nicht über den Conditioning-Pool.
  const easyJog = speedExercises.find((e) => e.slug === 'easy_jog') ?? null

  // ── 2. Measured sprint value within the aging window (max-velocity gate) ──
  const since = new Date(Date.now() - MEASURED_SPRINT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const { data: sprintEntries } = await supabase
    .from('metric_entries')
    .select('id, metrics!inner(slug)')
    .eq('user_id', input.user_id)
    .in('metrics.slug', SPRINT_METRIC_SLUGS)
    .gte('created_at', since)
    .limit(1)
  const hasMeasuredSprint = (sprintEntries ?? []).length > 0
  const allowMaxVelocity = hasMeasuredSprint && input.sprint_distance !== null && input.sprint_distance !== 'under_20m'

  // ── 3. Deterministic week layout ─────────────────────────────────────────
  // (Sprint-Env-Fix 09.10.: sprint_friendly_days entfällt — die Speed-Session
  // ist immer outdoor, jeder Tag ist sprinttauglich.)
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
  if ((input.pillar_levels.cod ?? 0) >= 2 && !layout.placement.days.some((d) => d.session_type === 'speed')) {
    notes.push('COD-Fokus ohne Speed-Tag: Richtungswechsel läuft als Mikro-Dosis im Warmup — ein zusätzlicher Trainingstag schafft eine echte Speed-Session')
  }

  // Umgebungs-Exklusivität (QA 19.10., gewichtete Fenster): Übungen, die von
  // den gewählten Umgebungen aus NUR am heutigen Ort machbar sind, werden im
  // Pattern-Fenster vorgezogen — die anderen Trainingstage können sie nicht
  // abdecken. Nur sinnvoll bei >1 Umgebung und festem Tages-Env.
  const envSlugSets = new Map<string, Set<string>>()
  const slugsForEnv = (envId: string): Set<string> => {
    if (!envSlugSets.has(envId)) {
      envSlugSets.set(envId, new Set(
        allowedRows.filter(sportGate).filter(makeExerciseFilter(filterMaps, envId)).map((r: any) => r.slug as string),
      ))
    }
    return envSlugSets.get(envId)!
  }
  const exclusiveCache = new Map<string, Set<string>>()
  const exclusiveForDay = (dayOfWeek: number): Set<string> | undefined => {
    const envId = dayEnvById.get(dayOfWeek)
    if (!envId || input.environment_ids.length < 2) return undefined
    if (!exclusiveCache.has(envId)) {
      const coveredElsewhere = new Set<string>()
      for (const other of input.environment_ids) {
        if (other === envId) continue
        for (const s of slugsForEnv(other)) coveredElsewhere.add(s)
      }
      exclusiveCache.set(envId, new Set([...slugsForEnv(envId)].filter((s) => !coveredElsewhere.has(s))))
    }
    return exclusiveCache.get(envId)
  }

  // ── 4. Prebuilt deterministic sessions ───────────────────────────────────
  const prebuiltSessions: PlannedSessionLike[] = []
  let orderIndex = 0
  const trainingDays = layout.placement.days.filter((d) => d.session_type === 'training')

  for (const day of layout.placement.days) {
    const dayExercises = exercisesForDay(day.day_of_week)
    if (day.session_type === 'speed') {
      const r = buildSpeedSession({
        day, exercises: speedExercises,
        levels: { sprints: input.pillar_levels.sprints ?? 0, cod: input.pillar_levels.cod ?? 0 },
        allowMaxVelocity, orderIndex: orderIndex++,
        environmentId: outdoorEnvId ?? undefined,
        sportGroup: input.sport_group_name || undefined,
      })
      if (r) { prebuiltSessions.push(r.session); notes.push(...r.notes) }
      else notes.push(`Speed-Session Tag ${day.day_of_week}: Pool leer — Session entfällt`)
    } else if (day.session_type === 'mobility') {
      const r = buildMobilitySession({
        day, exercises: dayExercises, orderIndex: orderIndex++, planCount: priorPlans,
        frameExercises: frameExtrasForDay(day.day_of_week),
        weightedSlugs: new Set(dayExercises
          .filter((e) => e.mobility_type === 'loaded' && isWeightLoaded(equipmentSlugsOf(e.id))).map((e) => e.slug)),
      })
      if (r) prebuiltSessions.push(withEnvironment(r.session, envForDay(day.day_of_week)))
      else notes.push(`Mobility-Session Tag ${day.day_of_week}: Pool zu klein — Session entfällt`)
    } else if (day.session_type === 'conditioning') {
      // Lauf-Anker nur an einem Outdoor-Tag: der Ort steht vor den Übungen fest (18.12.).
      const dayEnvIsOutdoor = envForDay(day.day_of_week) === outdoorEnvId && outdoorEnvId !== null
      const r = buildConditioningSession({
        day, exercises: dayExercises, orderIndex: orderIndex++,
        format: sessionFormat, planCount: priorPlans,
        sportGroup: input.sport_group_name || undefined,
        runAnchor: dayEnvIsOutdoor ? easyJog : null,
      })
      if (r) { prebuiltSessions.push(withEnvironment(r.session, envForDay(day.day_of_week))); notes.push(...r.notes.map((n) => `Tag ${day.day_of_week}: ${n}`)) }
      else notes.push(`Conditioning-Session Tag ${day.day_of_week}: Pool zu klein — Session entfällt`)
    }
  }

  // Der schwere Slot hat Vorrang (02.12.): seine Kandidaten sind je Muster
  // für die ganze Woche reserviert. Vorab über alle Trainingstage berechnet,
  // weil ein früher normaler Slot sonst dem späteren schweren die Übung nimmt.
  const reservedHeavy = reservedHeavySlugs(layout.workouts.map((w) => {
    const dayPool = exercisesForDay(w.day_of_week)
    return w.blocks.flatMap((block) => (block.patterns ?? []).map((p) => ({
      pattern: p.pattern, emphasis: p.emphasis,
      pool: dayPool.filter((e) => fillsStrengthSlot(e, p.pattern) && dosable(e, block.block_type)),
    })))
  }))

  // ── 5. Per-training-day contexts for runSessionV2 ────────────────────────
  const sessionBuildInputs: SessionBuildInput[] = layout.workouts.map((workout, workoutIdx) => {
    const day = trainingDays.find((d) => d.day_of_week === workout.day_of_week)!
    const dayExercises = exercisesForDay(workout.day_of_week)
    // Mit den Rahmen-Übungen: nur für Warm-up-/Cooldown-Pools und für das
    // Nachschlagen von Metadaten — Hauptblöcke lehnen above_max_level ab.
    const dayWithFrame = [...dayExercises, ...frameExtrasForDay(workout.day_of_week)]
    // Fenster-Offset pro Session (QA 11.10./18.10.): jede Session der Woche
    // sieht eine andere Scheibe der Füller-/Pattern-Pools — Ordinal statt
    // Wochentag, damit die Schichten lückenlos durchrotieren.
    const winOffset = fillerWindowOffset(priorPlans, workoutIdx)
    const sprintPoolSlugs = dayExercises
      .filter((e) => e.sprint_type !== null && (allowMaxVelocity || e.sprint_type !== 'max_velocity'))
      .map((e) => e.slug)
    const finisherPoolSlugs = conditioningPoolSlugs(dayExercises)
    // Pattern-Anforderungen der Kraftblöcke (Spec 2026-10-10 §1.2) + Pre-Degrade:
    // ein Pattern ohne Pool-Übungen wird aus Block UND Anforderungen entfernt
    // (Note), statt das LLM in eine unerfüllbare Validator-Schleife zu zwingen.
    const patternReqs: NonNullable<V2SessionContext['patternReqs']> = []
    for (const block of workout.blocks) {
      if (!block.patterns || block.patterns.length === 0) continue
      // Erst nach Muster filtern, dann das Dosierungs-Gate — sonst meldet es
      // jede Übung des Katalogs als Lücke im Kraftblock.
      const perPattern = new Map([...strengthPatternPools(dayExercises, block.patterns)]
        .map(([pattern, pool]) => [pattern, pool.filter((e) => dosable(e, block.block_type))]))
      const kept = block.patterns.filter((p) => {
        const slugs = (perPattern.get(p.pattern) ?? []).map((e) => e.slug)
        if (slugs.length === 0) {
          notes.push(`Tag ${workout.day_of_week}: Pattern ${p.pattern} ohne Pool-Übungen — Anforderung entfällt`)
          return false
        }
        // Normale Patterns: rotierendes 4er-Fenster (Heavy behält den vollen Pool —
        // der schwere Slot bleibt beim Klassiker, QA 10.10.). Präferenzen immer vorn.
        // Ebenen-Betonung (Spec 2026-10-11 §4): nur normal-Muster nehmen am Zyklus
        // teil; sagittal oder leerer Ebenen-Pool → exakt heutiges Verhalten.
        // Nicht-schwere Slots sehen die für den schweren Slot reservierten
        // Übungen nicht (Sicherheitsnetz in withoutReserved).
        const poolForPattern = p.emphasis === 'heavy'
          ? (perPattern.get(p.pattern) ?? [])
          : withoutReserved(perPattern.get(p.pattern) ?? [], reservedHeavy.get(p.pattern))
        const { planePin, planeFocus } = planeFocusForPattern(
          p.pattern, p.emphasis, planeWeights, nextPlanePosition, poolForPattern)
        patternReqs.push({
          block_type: block.block_type, pattern: p.pattern, emphasis: p.emphasis,
          slugs: patternSlugWindow(poolForPattern, p.emphasis, winOffset, planePin, exclusiveForDay(workout.day_of_week)),
          // Nachrück-Quelle für die Variation innerhalb der Woche. Heavy-Slot:
          // ohne light_only und die schwersten zuerst — rückt etwas nach, dann
          // die nächstbeste Hauptübung, nicht die alphabetisch erste.
          fullSlugs: p.emphasis === 'heavy'
            ? poolForPattern.filter((e) => !e.light_only && e.movement_type === 'sagittal')
              .sort((a, b) => (b.intensity_score ?? 5) - (a.intensity_score ?? 5) || a.slug.localeCompare(b.slug))
              .map((e) => e.slug)
            : poolForPattern.map((e) => e.slug).sort(),
          ...(planeFocus ? { planeFocus, planeSlugs: [planePin!] } : {}),
        })
        return true
      })
      block.patterns = kept
    }
    // Verletzungs-Constraint (Task 5, Review-Fix Finding 1): Lead-/Heavy-
    // Blöcke (block.emphasis === 'heavy', z.B. der Plyo-Lead-Tag oder die
    // Kraft-Lead-Säule bei heavy_lower) verlieren light_only-Übungen aus
    // ihrem Pool — analog zum Heavy-Zweig in patternSlugWindow, nur auf
    // Block- statt Pattern-Ebene. Extrahiert nach pool.ts (filterHeavyBlockPools),
    // damit die Regel unabhängig vom IO-lastigen Orchestrator getestet ist.
    const pools = filterHeavyBlockPools(buildBlockPools(dayWithFrame, workout.blocks), workout.blocks)
    const poolRecord: Record<string, string[]> = {}
    // Volle Pools der Fenster-Blöcke: Quelle zum Nachrücken, wenn das Fenster
    // in der Woche schon verbraucht ist (week-variation).
    const fullPools: Record<string, string[]> = {}
    for (const [bt, rawPool] of pools) {
      let pool = rawPool.filter((e) => dosable(e, bt))
      // Kraftblock-Pool (Quelle für die „Ergänzung"): ohne Übungen, die ein
      // heute NICHT schweres Muster für seinen schweren Slot reserviert hat.
      const blockDef = workout.blocks.find((b) => b.block_type === bt)
      if (blockDef?.patterns && blockDef.patterns.length > 0) {
        const heavyToday = new Set(blockDef.patterns.filter((p) => p.emphasis === 'heavy').map((p) => p.pattern))
        const blocked = new Set([...reservedHeavy].filter(([pattern]) => !heavyToday.has(pattern)).flatMap(([, slugs]) => [...slugs]))
        const needed = new Set(patternReqs.filter((r) => r.block_type === bt).flatMap((r) => r.slugs))
        pool = pool.filter((e) => needed.has(e.slug) || !blocked.has(e.slug))
      }
      if (bt === 'plyo' || bt === 'accessory' || bt === 'optional') fullPools[bt] = pool.map((e) => e.slug).sort()
      // Füller-Rotation (QA 10.10.): optional/accessory bekommen nur ein kleines,
      // mit dem Plan-Zähler rotierendes Fenster — sonst wählt das LLM aus dem
      // vollen Pool jedes Mal dieselben Favoriten. Plyo: größeres Fenster (6),
      // über movement_type balanciert — so ist pro Fenster garantiert eine
      // rotationale Option prominent. Prompt UND Validator sehen dasselbe Fenster.
      const windowed = (bt === 'optional' || bt === 'accessory') ? rotatedPoolWindow(pool, winOffset)
        : bt === 'plyo' ? rotatedPoolWindow(pool, winOffset, 6, (e) => e.movement_type)
        : pool
      // Prompt-Reihenfolge rotiert pro Generierung (QA 10.10.): LLMs greifen zu
      // früh gelisteten Übungen — ohne Rotation liefert Regenerieren denselben Plan.
      // Sport-Präferenzen stehen unrotiert ganz vorn.
      const pinned = windowed.filter((e) => e.preferred).map((e) => e.slug).sort()
      const rest = rotateSlugs(windowed.filter((e) => !e.preferred).map((e) => e.slug), winOffset)
      poolRecord[bt] = [...pinned, ...rest]
    }
    notes.push(...preDropEmptyPools(workout, poolRecord).map((n) => `Tag ${workout.day_of_week}: ${n}`))
    // Alles, was per Nachrücken in die Session kommen kann, braucht dieselben
    // Metadaten (Dosierung, Mess-Typ, bodyweight) wie die Fenster-Übungen.
    const refillSlugs = new Set([...Object.values(fullPools).flat(), ...patternReqs.flatMap((r) => r.fullSlugs ?? [])])
    const v2: V2SessionContext = {
      workout, day, pools: poolRecord, sprintPool: sprintPoolSlugs,
      conditioningFinisherPool: finisherPoolSlugs,
      conditioningFinisherFormat: finisherFormat, conditioningFinisherOffset: priorPlans,
      patternReqs,
      // Verletzungs-Constraints (Task 6): gleiches Threading wie poolMap —
      // letzte deterministische Instanz im Worker (stripForbiddenExercises).
      forbiddenSlugs,
      lightOnlySlugs,
      bodyweightOnlySlugs: dayWithFrame
        .filter((e) => isBodyweightOnly(e.id)).map((e) => e.slug)
        .filter((slug) => Object.values(poolRecord).some((pool) => pool.includes(slug))
          || refillSlugs.has(slug)
          || patternReqs.some((r) => r.slugs.includes(slug))),
      // Dosierung (Spec 2026-12-01): Regeln + Stufen-Eingaben, nur für die
      // Übungen dieser Session (der Context reist als Temporal-Payload).
      dosing: (() => {
        const chosen = new Set([...Object.values(poolRecord).flat(), ...refillSlugs, ...patternReqs.flatMap((r) => r.slugs)])
        const inSession = dayWithFrame.filter((e) => chosen.has(e.slug))
        return {
          goal: dosingGoal, rules: dosingRules,
          completedBySlug: Object.fromEntries(inSession
            .filter((e) => (completedByExerciseId.get(e.id) ?? 0) > 0)
            .map((e) => [e.slug, completedByExerciseId.get(e.id)!])),
          exercises: Object.fromEntries(inSession.map((e) => [e.slug, dosingMeta(e)])),
        }
      })(),
      fullPools,
      // Lasten: nur beladbare Übungen, die in dieser Session vorkommen können.
      loads: {
        bodyweightKg,
        exercises: Object.fromEntries(dayWithFrame
          .filter((e) => !isBodyweightOnly(e.id) && (Object.values(poolRecord).some((pool) => pool.includes(e.slug))
            || refillSlugs.has(e.slug) || patternReqs.some((r) => r.slugs.includes(e.slug))))
          .map((e) => [e.slug, loadInputs.get(e.id) ?? {}])),
      },
      // Leichte Ergänzung im Kraftblock (03.12.): erst ab 75 min; nie aus den
      // reservierten Übungen oder der Familie einer Übung des Blocks. Die
      // überwindenden Isometrien des Tages mit Körperhälfte (alle, nicht nur
      // die im Pool — für die Wochen-Regel).
      strengthAdditions: {
        reservedHeavySlugs: [...new Set([...reservedHeavy.values()].flatMap((slugs) => [...slugs]))].sort(),
        // Einseitig ist eine eigene Familie (18.12., wie v3/family.ts): Single-Leg RDL
        // (family deadlift) bleibt neben einem schweren Deadlift wählbar.
        familyBySlug: Object.fromEntries(dayExercises.filter((e) => e.family).map((e) => [e.slug, dayFamily(e)])),
        overcomingHalf: Object.fromEntries(dayExercises.filter(isOvercomingIsometric).map((e) => [e.slug, strengthHalf(e)])),
        allowLight: day.minutes >= LIGHT_ADDITION_MIN_MINUTES,
        lightPreferredSlugs: dayExercises.filter((e) => e.laterality === 'unilateral').map((e) => e.slug).sort(),
        lightCandidateSlugs: dayExercises.filter((e) => e.strength_pattern !== null && (e.intensity_score ?? 5) >= 5).map((e) => e.slug).sort(),
      },
      plyoMeta: (() => {
        const plyoSlugs = new Set(fullPools['plyo'] ?? [])
        return Object.fromEntries(dayExercises.filter((e) => plyoSlugs.has(e.slug))
          .map((e) => [e.slug, { slot: e.plyo_slot ?? null, direction: e.plyo_direction ?? null }]))
      })(),
      mobilityMeta: mobilityMetaFor(dayWithFrame, [...(poolRecord['warmup'] ?? []), ...(poolRecord['cooldown'] ?? [])]),
      preferredSlugs: [...new Set(dayExercises.filter((e) => e.preferred).map((e) => e.slug))].sort(),
      // Dosierungs-Härtung (11.10.): CNS-Kandidaten, die im Warmup-Pool dieses
      // Tages tatsächlich wählbar sind — leer = Validator-Check entfällt.
      // COD-Mikro-Dosis (18.10.): bei COD-Fokus ohne Speed-Tag verengt auf COD-Drills.
      warmupCnsAll: (() => {
        const warmupSlugs = new Set(poolRecord['warmup'] ?? [])
        return dayWithFrame.filter((e) => warmupSlugs.has(e.slug) && isCnsMicroDoseExercise(e)).map((e) => e.slug).sort()
      })(),
      warmupCnsPool: (() => {
        // Nur an Tagen mit Plyo oder Unterkörper-Kraft (02.12.) — sonst leer,
        // dann setzt runSessionV2 auch nichts ein.
        if (!needsCnsMicroDose(workout.blocks)) return []
        const warmupSlugs = new Set(poolRecord['warmup'] ?? [])
        const cns = dayWithFrame.filter((e) => warmupSlugs.has(e.slug) && isCnsMicroDoseExercise(e))
        const full = cns.map((e) => e.slug).sort()
        const codDrills = cns.filter((e) => e.category_slug === 'cod').map((e) => e.slug).sort()
        return codMicroCnsPool(full, codDrills, input.pillar_levels.cod ?? 0,
          layout.placement.days.some((d) => d.session_type === 'speed'), workoutIdx)
      })(),
      // Mess-Typ je wählbarem Slug (11.10.): nur die Pool-Slugs, nicht der ganze
      // Katalog — der Context reist als Temporal-Payload.
      measurementBySlug: (() => {
        const chosen = new Set([...Object.values(poolRecord).flat(), ...refillSlugs, ...sprintPoolSlugs])
        return Object.fromEntries(dayWithFrame.filter((e) => chosen.has(e.slug) && e.measurement_type)
          .map((e) => [e.slug, e.measurement_type as string]))
      })(),
    }
    return {
      spec: { day_of_week: workout.day_of_week, mode_slug: day.dose === 'maintenance' ? 'reduced' : 'full' },
      duration: { min: Math.max(20, day.minutes - 10), max: day.minutes },
      environment_id: envForDay(workout.day_of_week),
      blockPools: [],
      bodyRegions: [],
      warmupExercisesString: '', warmupSlugs: '', warmupCategorySlugs: [],
      cooldownExercisesString: '', cooldownSlugs: '', cooldownCategorySlugs: [],
      v2,
    } as SessionBuildInput
  })

  // ── 6. Summary + result ──────────────────────────────────────────────────
  const weekPlanSummary = layout.placement.days.map((d) => {
    if (d.session_type !== 'training') return `- ${DAY_NAMES[d.day_of_week]}: ${d.session_type}`
    const workout = layout.workouts.find((w) => w.day_of_week === d.day_of_week)
    const blocks = workout?.blocks.map((b) => b.variant ? `${b.block_type}(${b.variant})` : b.block_type).join(', ') ?? ''
    return `- ${DAY_NAMES[d.day_of_week]}: training [${d.heavy_lower ? 'heavy lower' : 'light'}${d.carries_sprint_block ? ', sprint block' : ''}] — ${blocks}`
  }).join('\n')
  if (undosable.size > 0) {
    notes.push(`Dosierung: keine Regel für ${[...undosable].sort().join(', ')} — aus dem Pool genommen`)
  }
  if (notes.length > 0) console.log(`prepareGenerationV2 notes:\n  ${notes.join('\n  ')}`)

  const userContext = buildUserContext(input, input.injury_constraints ?? [])

  // Akut-Hinweis (Task 6): mind. ein aktiver Constraint ist "acute" — der
  // User soll das im Plan selbst sehen, nicht nur in der internen Note.
  const weekPlanDescription = injuryExclusions.acute
    ? `Dein Wochenplan nach dem neuen Säulen-System. ${ACUTE_INJURY_NOTE}`
    : 'Dein Wochenplan nach dem neuen Säulen-System.'

  return {
    weekPlan: { name: 'Athletik-Woche', description: weekPlanDescription, sessions: [] },
    sessionBuildInputs,
    weekPlanSummary,
    userContext,
    exerciseSlugToMeasurementType: Object.fromEntries(exercises.map((e) => [e.slug, e.measurement_type ?? 'reps'])),
    exerciseSlugToBodyRegion: Object.fromEntries(exercises.map((e) => [e.slug, e.body_region ?? ''])),
    allExerciseSlugs: exercises.map((e) => e.slug),
    environmentIds: input.environment_ids,
    pathVersion: 'v2',
    prebuiltSessions: prebuiltSessions as any,
    injuryAdjusted,
    injuryConflicts,
    hypertrophyFocus: dosingGoal === 'hypertrophy',
  }
}

/** Einheit mit dem Ort, aus dem ihre Übungen stammen (18.12.); ohne Ort unverändert. */
function withEnvironment<T extends object>(session: T, environmentId: string | null): T {
  return environmentId ? { ...session, environment_id: environmentId } : session
}
