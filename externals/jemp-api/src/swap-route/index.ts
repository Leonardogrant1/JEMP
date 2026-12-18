// GET /api/swap-alternatives/:blockExerciseId (Spec 2026-10-19 §2).
// DEPLOY-KOPPLUNG: bundelt Worker-Filterlogik (v2/pool, v2/exercise-filter,
// taxonomy) — Änderungen dort erfordern auch einen jemp-api-Deploy.
import { sportAvoidedConstraints, type SportAvoidedTagRow } from '../../../jemp-temporal-worker/src/plan-generation/v2/sport-avoided-tags'
import { equipmentGroupsByExercise } from '../../../jemp-temporal-worker/src/plan-generation/equipment-groups'
import type { Request, Response } from 'express'
import { createClient } from '@supabase/supabase-js'
import { buildSwapPool } from './swap-pool'
import { derivePrescription, type CurrentPrescription } from './prescription'
import { inSportGroups, makeSportGate, usableEquipmentIds, warnMissingEnvironments, type ExerciseFilterMaps } from '../../../jemp-temporal-worker/src/plan-generation/v2/exercise-filter'
import { selectAll } from '../../../jemp-temporal-worker/src/plan-generation/select-all'
import { sportStyleOk, swapSlotSpec } from '../../../jemp-temporal-worker/src/plan-generation/v3/candidates'
import { loadClassOf } from '../../../jemp-temporal-worker/src/plan-generation/v3/load-class'
import type { AccessoryFocus, ExerciseRole, PowerType, V3Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v3/types'
import type { V2Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v2/pool'
import {
  buildInjuryExclusions, activeInjuryConstraints, applyInjuryExclusions,
  type InjuryConstraintRow,
} from '../../../jemp-temporal-worker/src/plan-generation/v2/injury-constraints'

// Katalog-Übung inkl. der Zusatzfelder, die der Handler für die Antwort und
// den Level-Check braucht (Spec §2: categories bleibt am Objekt, siehe
// makeExerciseFilter/buildSwapPool — Task 5 prüft row.categories.id direkt).
type CatalogExercise = V2Exercise & { categories: { id: string } | null; thumbnail_storage_path: string | null }

// Fehler-Guard (Review-Fund 1): ungeprüfte Supabase-Fehler liefen bisher via
// `?? []`/`?? null` klaglos durch und maskierten einen Ausfall als leere
// Antwort (200 mit alternatives: []). `must` wirft stattdessen — der
// Handler-weite try/catch fängt, loggt und antwortet 500.
function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as T
}

export async function swapAlternativesHandler(req: Request, res: Response): Promise<void> {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return }
  const supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) {
    // 401-Diagnose nur lokal: unterscheidet Signatur-Mismatch (Token von
    // anderer Supabase-Instanz) von session_not_found (lokale DB resettet).
    if (process.env.NODE_ENV !== 'production') console.warn('swap-alternatives 401:', authError?.message ?? 'no user')
    res.status(401).json({ error: 'Unauthorized' }); return
  }

  try {
  // 1. Zeile + Kontext (Service-Role: Ownership selbst prüfen!)
  const { data: row, error: rowError } = await supabase
    .from('workout_session_block_exercises')
    .select(`id, exercise_id, assigned_pattern, pattern_emphasis,
      target_sets, target_reps_min, target_reps_max, target_duration_seconds,
      target_distance_meters, target_rest_seconds, target_load_type, target_load_value,
      is_amrap, target_rounds, workout_plan_session_block_exercise_id,
      workout_session_blocks!inner ( block_types ( slug ),
        workout_plan_session_blocks ( emphasis ),
        workout_sessions!inner ( id, user_id, scheduled_at, environment_id,
          workout_plans ( generator_version ), workout_plan_sessions ( week_index ) ) )`)
    .eq('id', req.params.blockExerciseId)
    .maybeSingle()
  if (rowError) {
    console.error('swap-alternatives: row fetch failed', rowError.message)
    res.status(500).json({ error: 'Internal error' }); return
  }
  const session = (row as any)?.workout_session_blocks?.workout_sessions
  if (!row || session?.user_id !== user.id) { res.status(404).json({ error: 'Not found' }); return }
  const blockTypeSlug = (row as any).workout_session_blocks?.block_types?.slug as string
  // Finding 2 (Review 01.11.): Block-Emphasis für den light_only-Heavy-Gate
  // in buildSwapPool — ein heavy Plyo-Lead-Block hat kein Pattern und wird
  // vom bestehenden `heavy`-Flag (Pattern-Kontext) nicht erfasst.
  const blockEmphasis = (row as any).workout_session_blocks?.workout_plan_session_blocks?.emphasis as 'heavy' | 'normal' | 'light' | null ?? null
  // v3-Pläne (Task 18) tauschen über die Slot-Semantik des v3-Generators.
  const isV3 = (session?.workout_plans as { generator_version?: string | null } | null)?.generator_version === 'v3'

  // 2. User-Presets + Übungskatalog (Selects wie prepareGenerationV2/prepare-
  // plan-generation) — alles in EINEM Fan-out (Review 20.10., K3): Session-
  // Dedupe, Occurrence-Count und Sport-Gruppe hingen vorher als 2-3 serielle
  // Roundtrips vor/hinter dem Promise.all, obwohl sie nur row/session-Daten
  // brauchen (Sport fährt als Relation im Profil-Select mit).
  const blueprintExerciseId = (row as any).workout_plan_session_block_exercise_id as string | null
  // v3 (Final-Review I2): „für alle" trifft dieselbe Stelle in allen Wochen-
  // Vorlagen der Einheit — dieselbe Menge, die die App tauscht (fn_unit_swap_targets).
  const futureCountQuery = isV3 && blueprintExerciseId && session.scheduled_at
    ? (async (): Promise<{ count: number | null; error: { message: string } | null }> => {
        const r = await supabase.rpc('fn_unit_swap_targets', { p_block_exercise_id: (row as any).id })
        return { count: r.error ? null : (r.data as unknown[] | null)?.length ?? 0, error: r.error }
      })()
    : blueprintExerciseId && session.scheduled_at
    ? supabase
        .from('workout_session_block_exercises')
        .select('id, workout_session_blocks!inner(workout_sessions!inner(scheduled_at, status))', { count: 'exact', head: true })
        .eq('workout_plan_session_block_exercise_id', blueprintExerciseId)
        .neq('id', (row as any).id)
        .gte('workout_session_blocks.workout_sessions.scheduled_at', session.scheduled_at)
        .in('workout_session_blocks.workout_sessions.status', ['scheduled', 'in_progress'])
    : Promise.resolve({ count: 0, error: null } as { count: number | null; error: { message: string } | null })
  const [
    userProfileRes,
    userEquipRes,
    userEnvRes,
    equipEnvRes,
    exerciseRes,
    exerciseEnvRes,
    exerciseEquipRes,
    exerciseBlockRes,
    exerciseRegionRes,
    sportGroupRes,
    equipmentRes,
    sessionRowsRes,
    futureCountRes,
    exerciseContraindicationRes,
    injuryConstraintRes,
    sportAvoidedRes,
  ] = await Promise.all([
    supabase.from('user_profiles').select('sport_id, user_category_levels(category_id, level_score), sports(group_name, athletic_group)').eq('id', user.id).single(),
    supabase.from('user_equipments').select('equipment_id').eq('user_id', user.id),
    supabase.from('user_environments').select('environment_id').eq('user_id', user.id),
    supabase.from('user_equipment_environments').select('equipment_id, environment_id').eq('user_id', user.id),
    // v3-Felder nur für v3-Pläne: der v2-Pfad bleibt unverändert.
    selectAll((from, to) => supabase.from('exercises').select(`id, slug, name, body_region, dominant_region, strength_pattern, plyo_type, plyo_slot, core_type, sprint_type, covered_patterns, laterality, min_level, max_level, intensity_score, measurement_type, exercise_type, mobility_type, movement_type, is_explosive, is_sport_specific, is_live, thumbnail_storage_path, categories(id, slug)${isV3 ? ', plyo_direction, isometric_type, family, roles, heavy_ok, focus, role_max_level, power_type, crosses_feet, fight_stance, rotation_lower_body_driven, is_combo' : ''}`).order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_environments').select('exercise_id, environment_id').order('exercise_id').order('environment_id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_equipments').select('exercise_id, equipment_id, requirement_group').order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_blocks').select('exercise_id, block_types(slug)').order('id').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_regions').select('exercise_id, region, role').order('exercise_id').order('region').range(from, to)),
    selectAll((from, to) => supabase.from('exercise_sport_groups').select('exercise_id, sport_group').order('exercise_id').order('sport_group').range(from, to)),
    supabase.from('equipments').select('id, slug, name_i18n, always_available'),
    // Session-Dedupe (QA 19.10.): bereits in dieser Session verplante Übungen
    // sind keine Alternativen. Zweistufig statt Embedded-Join: PostgREST packt
    // den Session-Filter sonst in ein korreliertes LATERAL-Subquery mit LIMIT,
    // das den Planner zum Seq-Scan über alle wsbe-Zeilen zwingt (Prod Ø 4,4s,
    // ab 8s Statement-Timeout; zweistufig <1ms, EXPLAIN 03.11.).
    (async (): Promise<{ data: { exercise_id: string }[] | null; error: { message: string } | null }> => {
      const blocksRes = await supabase
        .from('workout_session_blocks')
        .select('id')
        .eq('workout_session_id', session.id)
      if (blocksRes.error) return { data: null, error: blocksRes.error }
      const blockIds = (blocksRes.data ?? []).map((b) => b.id)
      if (blockIds.length === 0) return { data: [], error: null }
      return supabase
        .from('workout_session_block_exercises')
        .select('exercise_id')
        .in('workout_session_block_id', blockIds)
    })(),
    futureCountQuery,
    // Verletzungs-Constraints (Task 7, analog prepare-v2.ts/prepare-plan-
    // generation.ts): Tags je Übung + aktive User-Constraints — Fehler hier
    // dürfen nie wie "keine Constraints" aussehen (Fail-closed, `must` wirft).
    selectAll((from, to) => supabase.from('exercise_contraindications').select('exercise_id, contraindication_tags(slug)').order('exercise_id').order('contraindication_tag_id').range(from, to)),
    supabase.from('user_injury_constraints').select('mode, acute, revoked_at, confirmed_at, contraindication_tags(slug)').eq('user_id', user.id),
    supabase.from('sport_avoided_tags').select('athletic_group, sport_id, contraindication_tags(slug)'),
  ])
  const userProfile = must(userProfileRes, 'user_profiles')
  const userEquipRows = must(userEquipRes, 'user_equipments')
  const userEnvRows = must(userEnvRes, 'user_environments')
  const equipEnvRows = must(equipEnvRes, 'user_equipment_environments')
  const exerciseRows = must(exerciseRes, 'exercises')
  const exerciseEnvRows = must(exerciseEnvRes, 'exercise_environments')
  const exerciseEquipRows = must(exerciseEquipRes, 'exercise_equipments')
  const exerciseBlockRows = must(exerciseBlockRes, 'exercise_blocks')
  const exerciseRegionRows = must(exerciseRegionRes, 'exercise_regions')
  const sportGroupRows = must(sportGroupRes, 'exercise_sport_groups')
  const equipmentRows = must(equipmentRes, 'equipments')
  const sessionExerciseIds = new Set((must(sessionRowsRes, 'session exercises') ?? []).map((r: any) => r.exercise_id as string))
  const exerciseContraindicationRows = must(exerciseContraindicationRes, 'exercise_contraindications')
  const injuryConstraintRows = must(injuryConstraintRes, 'user_injury_constraints')

  // Verletzungs-Constraints (Task 7): Tags je Übung aus exercise_contraindications
  // (gleiches Mapping wie prepare-v2.ts) + aktive Constraints des Users →
  // Ausschluss-Sets für buildSwapPool.
  const tagsByExercise = new Map<string, Set<string>>()
  for (const r of exerciseContraindicationRows ?? []) {
    const slug = (r.contraindication_tags as { slug?: string } | null)?.slug
    if (!slug) continue
    if (!tagsByExercise.has(r.exercise_id)) tagsByExercise.set(r.exercise_id, new Set())
    tagsByExercise.get(r.exercise_id)!.add(slug)
  }
  // Gemiedene Merkmale der Sportart (18.12., z. B. Dips bei Überkopfsport) sperren wie Verletzungen.
  const sportAvoidedRows = must(sportAvoidedRes, 'sport_avoided_tags')
  const profileSport = (userProfile as any)?.sports as { athletic_group?: string | null } | null
  const injuryExclusions = buildInjuryExclusions([
    ...activeInjuryConstraints((injuryConstraintRows ?? []) as unknown as InjuryConstraintRow[]),
    ...sportAvoidedConstraints((sportAvoidedRows ?? []) as SportAvoidedTagRow[], profileSport?.athletic_group ?? null, (userProfile as any)?.sport_id ?? null),
  ], tagsByExercise)
  if (futureCountRes.error) throw new Error(`future_occurrence_count: ${futureCountRes.error.message}`)
  const futureOccurrenceCount = futureCountRes.count ?? 0

  // Sport-Gruppe fährt als Relation im Profil-Select mit (sport_id → sports).
  const sportGroupName = ((userProfile as any)?.sports as { group_name?: string } | null)?.group_name ?? undefined

  const categoryLevels = (userProfile?.user_category_levels ?? []) as Array<{ category_id: string; level_score: number }>
  const equipmentIds = (userEquipRows ?? []).map((r: any) => r.equipment_id as string)
  const environmentIds = (userEnvRows ?? []).map((r: any) => r.environment_id as string)

  const equipmentEnvMap = new Map<string, Set<string>>()
  for (const r of equipEnvRows ?? []) {
    if (!equipmentEnvMap.has(r.equipment_id)) equipmentEnvMap.set(r.equipment_id, new Set())
    equipmentEnvMap.get(r.equipment_id)!.add(r.environment_id)
  }

  const envByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEnvRows ?? []) {
    if (!envByExercise.has(r.exercise_id)) envByExercise.set(r.exercise_id, new Set())
    envByExercise.get(r.exercise_id)!.add(r.environment_id)
  }
  warnMissingEnvironments((exerciseRows ?? []) as any[], envByExercise, 'swap')
  const equipByExercise = new Map<string, Set<string>>()
  for (const r of exerciseEquipRows ?? []) {
    if (!r.equipment_id) continue
    if (!equipByExercise.has(r.exercise_id!)) equipByExercise.set(r.exercise_id!, new Set())
    equipByExercise.get(r.exercise_id!)!.add(r.equipment_id)
  }
  const regionsByExercise = new Map<string, Array<{ region: string; role: string }>>()
  for (const r of exerciseRegionRows ?? []) {
    if (!regionsByExercise.has(r.exercise_id)) regionsByExercise.set(r.exercise_id, [])
    regionsByExercise.get(r.exercise_id)!.push({ region: r.region, role: r.role })
  }
  const blocksByExercise = new Map<string, string[]>()
  for (const r of exerciseBlockRows ?? []) {
    const slug = (r.block_types as { slug?: string } | null)?.slug
    if (!slug || !r.exercise_id) continue
    if (!blocksByExercise.has(r.exercise_id)) blocksByExercise.set(r.exercise_id, [])
    blocksByExercise.get(r.exercise_id)!.push(slug)
  }
  const sportGroupsByExercise = new Map<string, Set<string>>()
  for (const r of sportGroupRows ?? []) {
    if (!sportGroupsByExercise.has(r.exercise_id)) sportGroupsByExercise.set(r.exercise_id, new Set())
    sportGroupsByExercise.get(r.exercise_id)!.add(r.sport_group)
  }
  const athleticGroup = ((userProfile as any)?.sports as { athletic_group?: string } | null)?.athletic_group ?? null
  const baseSportGate = makeSportGate(sportGroupsByExercise, sportGroupName, athleticGroup)
  // Leiter-Drills nach Sportstil (Überkreuzen/Kampfstand, 18.12.) wie im v3-Generator.
  const sportGate = (r: any) => baseSportGate(r) && sportStyleOk(r, athleticGroup)

  const lang = (req.query.lang as string) || 'de'
  const equipmentNameById = new Map<string, string>()
  for (const r of equipmentRows ?? []) {
    const name = (r.name_i18n as Record<string, string> | null)?.[lang] ?? (r.name_i18n as Record<string, string> | null)?.de
    equipmentNameById.set(r.id, name ?? r.id)
  }

  const filterMaps: ExerciseFilterMaps = {
    envByExercise, equipByExercise, equipGroupsByExercise: equipmentGroupsByExercise(exerciseEquipRows),
    alwaysAvailableEquip: new Set((equipmentRows ?? []).filter((r: any) => r.always_available).map((r: any) => r.id as string)),
    userEnvs: new Set(environmentIds),
    userEquip: new Set(equipmentIds),
    equipmentEnvs: equipmentEnvMap,
    levelByCategoryId: new Map(categoryLevels.map((cl) => [cl.category_id, cl.level_score])),
    hasLevelData: categoryLevels.length > 0,
  }

  const toV2 = (r: any): CatalogExercise => ({
    id: r.id, slug: r.slug, name: r.name,
    category_slug: r.categories?.slug ?? '',
    body_region: r.body_region, dominant_region: r.dominant_region,
    strength_pattern: r.strength_pattern, plyo_type: r.plyo_type, plyo_slot: r.plyo_slot ?? null,
    core_type: r.core_type, sprint_type: r.sprint_type,
    covered_patterns: r.covered_patterns, laterality: r.laterality,
    min_level: r.min_level, max_level: r.max_level,
    intensity_score: r.intensity_score, measurement_type: r.measurement_type,
    exercise_type: r.exercise_type ?? null,
    mobility_type: r.mobility_type ?? null,
    legacy_block_slugs: blocksByExercise.get(r.id) ?? null,
    movement_type: r.movement_type ?? 'sagittal', is_explosive: r.is_explosive ?? false,
    regions: regionsByExercise.get(r.id) ?? null,
    is_sport_specific: r.is_sport_specific ?? false,
    categories: r.categories ?? null,
    thumbnail_storage_path: r.thumbnail_storage_path ?? null,
    // Paritäts-Fix (Review-Fund 2): wie toV2 im Worker (prepare-v2.ts) — buildSwapPool
    // liest preferred heute nicht, künftige Sortierung könnte aber darauf aufbauen.
    preferred: inSportGroups(sportGroupsByExercise.get(r.id), sportGroupName, athleticGroup),
  })

  // Roh-Katalog, NICHT vorgefiltert (anders als prepareGenerationV2): buildSwapPool
  // wendet sportGate/Level-Filter selbst an, damit "locked" (zu schwere Übungen,
  // Level-Check bewusst übersprungen) weiterhin im Kandidatenpool auftaucht.
  const exercises: CatalogExercise[] = (exerciseRows ?? []).map(toV2)
  const currentExercise = exercises.find((e) => e.id === (row as any).exercise_id)
  if (!currentExercise) { res.status(404).json({ error: 'Not found' }); return }
  // Abgeschaltete Übungen (is_live = false) sind keine Alternativen — die aktuelle
  // darf aber abgeschaltet sein (Altplan), deshalb erst nach dem find.
  const liveIds = new Set((exerciseRows ?? []).filter((r: any) => r.is_live !== false).map((r: any) => r.id))
  const liveExercises = exercises.filter((e) => liveIds.has(e.id))

  // v3 (Task 18): Slot aus der aktuellen Übung, Katalog als V3Exercise. Lastklasse
  // je Übung über das am Tag nutzbare Equipment (wie loadClassForDay im Worker).
  let v3: { spec: NonNullable<ReturnType<typeof swapSlotSpec>>; byId: Map<string, V3Exercise> } | undefined
  if (isV3) {
    const equipmentSlugById = new Map((equipmentRows ?? []).map((r: any) => [r.id as string, r.slug as string]))
    const usable = usableEquipmentIds(filterMaps, session.environment_id ?? null)
    const rowById = new Map((exerciseRows ?? []).map((r: any) => [r.id as string, r]))
    const byId = new Map<string, V3Exercise>()
    for (const e of exercises) {
      const r: any = rowById.get(e.id)
      const usableSlugs = [...(equipByExercise.get(e.id) ?? [])]
        .filter((id) => usable.has(id)).map((id) => equipmentSlugById.get(id) ?? '')
      const categoryId = e.categories?.id
      byId.set(e.id, {
        ...e,
        plyo_direction: r.plyo_direction ?? null,
        isometric_type: r.isometric_type ?? null,
        family: r.family ?? null,
        light_only: injuryExclusions.lightOnlyIds.has(e.id),
        roles: (r.roles ?? []) as ExerciseRole[],
        heavy_ok: r.heavy_ok ?? false,
        focus: (r.focus ?? null) as AccessoryFocus | null,
        role_max_level: r.role_max_level ?? null,
        power_type: (r.power_type ?? null) as PowerType | null,
        rotation_lower_body_driven: !!r.rotation_lower_body_driven,
        is_combo: !!r.is_combo,
        load_class: loadClassOf(usableSlugs),
        user_level: filterMaps.hasLevelData && categoryId ? (filterMaps.levelByCategoryId.get(categoryId) ?? null) : null,
      })
    }
    const spec = swapSlotSpec(blockTypeSlug, byId.get(currentExercise.id)!,
      (row as any).assigned_pattern ?? null, (row as any).pattern_emphasis ?? null)
    // Blocktyp ohne v3-Rolle (Warm-up, Cooldown) oder Kraft ohne Muster: v2-Tausch.
    if (spec) v3 = { spec, byId }
  }

  // 3. Pool + Vorgaben
  // Verletzungs-Constraint (Task 7, Review Focus 5): blockierte Übungen raus,
  // BEVOR buildSwapPool alternatives/locked berechnet — currentExercise bleibt
  // unangetastet (sie ist ohnehin über den id-Check in inGroup draußen, auch
  // wenn der User gerade SIE als Grund für den Swap blockiert hat).
  // injuryExclusions wandert zusätzlich mit in buildSwapPool (Defense-in-Depth
  // für blocked + light_only-Heavy-Gate, siehe swap-pool.ts inGroup).
  const { alternatives, locked } = buildSwapPool({
    exercises: applyInjuryExclusions(liveExercises, injuryExclusions), maps: filterMaps, sportGate,
    dayEnvId: session.environment_id ?? null,
    blockTypeSlug, currentExercise,
    assignedPattern: (row as any).assigned_pattern ?? null,
    patternEmphasis: (row as any).pattern_emphasis ?? null,
    blockEmphasis,
    excludeExerciseIds: sessionExerciseIds,
    injuryExclusions,
    v3,
  })

  const currentPrescription: CurrentPrescription = {
    target_sets: (row as any).target_sets, target_reps_min: (row as any).target_reps_min,
    target_reps_max: (row as any).target_reps_max, target_duration_seconds: (row as any).target_duration_seconds,
    target_distance_meters: (row as any).target_distance_meters, target_rest_seconds: (row as any).target_rest_seconds,
    target_load_type: (row as any).target_load_type, target_load_value: (row as any).target_load_value,
    is_amrap: (row as any).is_amrap, target_rounds: (row as any).target_rounds,
  }

  // 4. Response-Assembly (future_occurrence_count läuft seit Review 20.10.
  //    parallel im Promise.all oben mit)
  const toExerciseDto = (e: CatalogExercise) => ({
    id: e.id, slug: e.slug, name: e.name,
    thumbnail_storage_path: e.thumbnail_storage_path ?? null,
    equipment: [...(equipByExercise.get(e.id) ?? [])].map((id) => equipmentNameById.get(id) ?? id),
  })
  // Deload-Woche eines v3-Plans (Spec 5.5, Ruling T14): kein Satz bis zum Versagen,
  // auch nicht nach einem Tausch.
  const deloadWeek = isV3 && (session?.workout_plan_sessions as { week_index?: number | null } | null)?.week_index === 4
  res.json({
    alternatives: alternatives.map((alt) => {
      const prescription = derivePrescription(currentPrescription, {
        measurement_type: alt.measurement_type,
        requiresEquipment: (equipByExercise.get(alt.id)?.size ?? 0) > 0,
      }, blockTypeSlug)
      return {
        exercise: toExerciseDto(alt as CatalogExercise),
        prescription: deloadWeek ? { ...prescription, is_amrap: false } : prescription,
      }
    }),
    locked: locked.map((l) => ({ exercise: toExerciseDto(l.exercise as CatalogExercise), unlock_level: l.unlock_level })),
    future_occurrence_count: futureOccurrenceCount,
  })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('swap-alternatives: failed', message)
    res.status(500).json({ error: 'Internal error' })
  }
}
