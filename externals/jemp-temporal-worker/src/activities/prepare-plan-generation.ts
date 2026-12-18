// externals/jemp-temporal-worker/src/activities/prepare-plan-generation.ts
import { getSupabaseClient } from 'src/utils/supabase'
import { getOpenAIClient } from 'src/utils/openai'
import { prepareGeneration, PrepareResult } from 'src/plan-generation/generate-plan'
import { prepareGenerationV2, shouldUseV2, parseDayDurations } from 'src/plan-generation/v2/prepare-v2'
import { prepareGenerationV3 } from 'src/plan-generation/v3/prepare-v3'
import { activeInjuryConstraints, type InjuryConstraintRow } from 'src/plan-generation/v2/injury-constraints'
import { freezeLegacyCategories, freezeLegacySportCategories } from 'src/plan-generation/legacy-categories'
import { intensityToPoints, pointsToLoadProfile } from 'src/plan-generation/helpers'

/** Sportgruppe und Sport-ID für v3. Ohne sport_id (Profile ohne Sport) keine
 *  Abfrage — `eq('id', null)` wäre ein uuid-Fehler —, dann beide null und die
 *  Prioritäten fallen auf general bzw. Gewicht 1 zurück. Ein Ladefehler wirft. */
export async function v3SportFields(
  sportId: string | null | undefined,
  load: (id: string) => PromiseLike<{ data: { id: string; athletic_group: string | null } | null; error: { message: string } | null }>,
): Promise<{ athletic_group: string | null; sport_id: string | null }> {
  if (!sportId) return { athletic_group: null, sport_id: null }
  const { data, error } = await load(sportId)
  if (error) throw new Error(`Failed to load sport for v3: ${error.message}`)
  return { athletic_group: data?.athletic_group ?? null, sport_id: data?.id ?? null }
}

export async function preparePlanGeneration(input: { userId: string }): Promise<PrepareResult> {
  const { userId } = input
  const supabase = getSupabaseClient()
  const openai = getOpenAIClient()

  // ── Fetch user profile ───────────────────────────────────────────────────
  const { data: userProfile, error: profileError } = await supabase
    .from('user_profiles')
    .select('*, user_category_levels(category_id, level_score)')
    .eq('id', userId)
    .single()
  if (profileError || !userProfile) throw new Error(`User profile not found: ${profileError?.message}`)

  const categoryLevels = userProfile.user_category_levels as Array<{ category_id: string; level_score: number }>

  // ── Fetch equipment ───────────────────────────────────────────────────────
  const { data: userEquipRows } = await supabase
    .from('user_equipments')
    .select('equipment_id')
    .eq('user_id', userId)

  const equipmentIds = (userEquipRows ?? []).map((e: any) => e.equipment_id) as string[]

  // ── Fetch injury constraints ─────────────────────────────────────────────
  // Sicherheits-Feature: bei Fetch-Fehler NICHT auf leer defaulten (Fail-Open-
  // Risiko — ein DB-Fehler darf nie wie "User hat keine Constraints" aussehen).
  const { data: injuryConstraintRows, error: injuryConstraintsError } = await supabase
    .from('user_injury_constraints')
    .select('mode, acute, revoked_at, confirmed_at, contraindication_tags(slug)')
    .eq('user_id', userId)
  if (injuryConstraintsError) {
    throw new Error(`Failed to load injury constraints: ${injuryConstraintsError.message}`)
  }

  // ── Fetch environments ───────────────────────────────────────────────────
  const { data: userEnvRows } = await supabase
    .from('user_environments')
    .select('environment_id, environments(slug)')
    .eq('user_id', userId)

  const environmentIds = (userEnvRows ?? []).map((r: any) => r.environment_id as string)
  const environmentSlugs = (userEnvRows ?? []).map((r: any) => r.environments?.slug as string).filter(Boolean)

  // ── Fetch equipment-environment mapping ──────────────────────────────────
  const { data: equipEnvRows } = await supabase
    .from('user_equipment_environments')
    .select('equipment_id, environment_id')
    .eq('user_id', userId)

  const equipmentEnvMap = new Map<string, string[]>()
  for (const row of equipEnvRows ?? []) {
    const existing = equipmentEnvMap.get(row.equipment_id) ?? []
    equipmentEnvMap.set(row.equipment_id, [...existing, row.environment_id])
  }
  const equipmentEnvironments = Array.from(equipmentEnvMap.entries()).map(([equipment_id, environment_ids]) => ({
    equipment_id,
    environment_ids,
  }))

  // ── Fetch sport + categories ─────────────────────────────────────────────
  const { data: sportData } = await supabase
    .from('sports')
    .select('slug, group_name, athletic_group, sport_category_relevance(relevance, categories(slug))')
    .eq('id', userProfile.sport_id)
    .single()

  const sportRequiredCategories = ((sportData?.sport_category_relevance ?? []) as any[])
    .map((r: any) => ({ category: r.categories?.slug, relevance: r.relevance }))
    .sort((a: any, b: any) => b.relevance - a.relevance)

  const { data: requiredRegionRows } = await supabase
    .from('sport_required_regions')
    .select('body_region')
    .eq('sport_id', userProfile.sport_id)
  const sportRequiredRegions = (requiredRegionRows ?? []).map((r: any) => r.body_region as string)

  const { data: targetedCategoriesData } = await supabase
    .from('user_targeted_categories')
    .select('priority, categories(slug)')
    .eq('user_id', userId)

  const userFocusCategories = ((targetedCategoriesData ?? []) as any[])
    .map((t: any) => ({ category: t.categories?.slug, priority: t.priority }))
    .sort((a: any, b: any) => a.priority - b.priority)

  // ── Build plan input ─────────────────────────────────────────────────────
  const weeklySchedule = (userProfile.weekly_schedule as any) ?? { sessions: [], notes: null }
  const loadScore = weeklySchedule.sessions.reduce((sum: number, s: any) => sum + intensityToPoints(s.intensity), 0)
  const loadProfile = pointsToLoadProfile(loadScore)
  const dayEnvironments = (userProfile.day_environments as Array<{ day_of_week: number; environment_id: string }> | null) ?? []

  // Untertoleranz pro Label (min): wie weit der Generator UNTER das Label gehen
  // darf, wenn ein Modus kürzer ist. Das .max wird NICHT mehr als Budget benutzt
  // (siehe nominalMinutes) — es bliebe sonst das obere Spannen-Ende.
  const durationMap: Record<string, { min: number; max: number }> = {
    '30min': { min: 30, max: 30 },
    '45min': { min: 30, max: 45 },
    '60min': { min: 45, max: 60 },
    '90min': { min: 60, max: 90 },
  }
  const durationPref = durationMap[userProfile.preferred_session_duration ?? '60min'] ?? { min: 45, max: 60 }

  // Session-Budget = der LABEL-Wert, auf den der Generator baut (nicht das
  // Spannen-Max). Fix 08.11.: "60min" lieferte vorher durationPref.max = 75 →
  // 75-Min-Trainingstage trotz 60-Min-Einstellung (wiederholte "zu lang"-
  // Beschwerden). Jetzt baut "60min" auf 60; die Untertoleranz (min) bleibt.
  const nominalMinutes: Record<string, number> = { '30min': 30, '45min': 45, '60min': 60, '90min': 90 }
  const sessionBudgetMinutes = nominalMinutes[userProfile.preferred_session_duration ?? '60min'] ?? 60

  // ── Activation gate (spec §6.5): only wizard-written pillar levels switch
  // to the v2 path; translated legacy rankings (set_by_wizard=false) never do.
  const { data: pillarRows } = await supabase
    .from('user_pillar_levels')
    .select('level, set_by_wizard, categories(slug)')
    .eq('user_id', userId)

  const legacyInput = {
      sport_slug: sportData?.slug ?? '',
      sport_group_name: (sportData as any)?.group_name ?? '',
      athletic_group: (sportData as any)?.athletic_group ?? null,
      preferred_workout_days: userProfile.preferred_workout_days ?? [],
      min_session_duration: durationPref.min,
      max_session_duration: sessionBudgetMinutes,
      weekly_schedule: weeklySchedule,
      load_score: loadScore,
      load_profile: loadProfile,
      environment_ids: environmentIds,
      environment_slugs: environmentSlugs,
      equipment_ids: equipmentIds,
      equipment_environments: equipmentEnvironments,
      category_levels: categoryLevels,
      sport_required_categories: freezeLegacySportCategories(sportRequiredCategories),
      sport_required_regions: sportRequiredRegions,
      user_focus_categories: freezeLegacyCategories(userFocusCategories),
      day_environments: dayEnvironments,
      schedule_notes: userProfile.schedule_notes ?? null,
    }

  if (shouldUseV2((pillarRows ?? []) as Array<{ set_by_wizard: boolean }>)) {
    const pillarLevels: Record<string, 1 | 2 | 3> = {}
    for (const row of (pillarRows ?? []) as any[]) {
      if (row.set_by_wizard && row.categories?.slug) pillarLevels[row.categories.slug] = row.level
    }
    const v2Input = {
      ...legacyInput,
      user_id: userId,
      pillar_levels: pillarLevels,
      sprints_covered_by_club: (userProfile as any).sprints_covered_by_club ?? false,
      sprint_distance: (userProfile as any).sprint_distance ?? null,
      day_minutes: parseDayDurations((userProfile as any).preferred_day_durations),
      injury_constraints: activeInjuryConstraints((injuryConstraintRows ?? []) as unknown as InjuryConstraintRow[]),
      injury_extraction_status: (userProfile as any).injury_extraction_status ?? 'pending',
      training_focus: ((userProfile as any).training_focus === 'hypertrophy' ? 'hypertrophy' : 'strength') as 'hypertrophy' | 'strength',
    }
    // Generator v3 (Spec §10): nur mit user_profiles.generator_version = 'v3'.
    // Ohne Spalte oder Flag läuft alles exakt wie bisher. Sport-Gruppe und -ID
    // in eigener Abfrage, damit der bestehende Sport-Select unverändert bleibt.
    if ((userProfile as any).generator_version === 'v3') {
      const sportFields = await v3SportFields(userProfile.sport_id, async (id) =>
        supabase.from('sports').select('id, athletic_group').eq('id', id).maybeSingle())
      return prepareGenerationV3({ ...v2Input, ...sportFields }, supabase)
    }
    return prepareGenerationV2(v2Input, supabase, openai)
  }

  return prepareGeneration(
    legacyInput,
    supabase,
    openai,
  )
}
