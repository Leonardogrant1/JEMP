// Lädt die aktuellen Plan-Einstellungen (Profil + DB) in die Form des
// Onboarding-Stores, damit der Plan-Chat denselben Arbeitspuffer nutzt.
import type { AthleticGroup } from '@/constants/athletic-groups';
import type { PillarLevel } from '@/lib/pillar-budget';
import type { UserProfile } from '@/providers/current-user-provider';
import { supabase } from '@/services/supabase/client';
import type { OnboardingState } from '@/stores/onboarding-store';

export type PlanChatRows = {
    environments: { id: string; slug: string }[];
    userEnvironmentIds: string[];
    userEquipmentIds: string[];
    equipmentEnvironments: { equipment_id: string; environment_id: string }[];
    pillarLevels: PillarLevel[];
    // Das Profil-Select lädt athletic_group nicht — separat aus sports geholt
    athleticGroup: AthleticGroup | null;
    // Geräte der Orte des Nutzers (environment_equipments) — Basis für deselectedEquipmentIds
    availableEquipmentIds: string[];
};

/** Rein: Profil + Rows → Store-Felder. */
export function buildPlanChatState(profile: UserProfile, rows: PlanChatRows): Partial<OnboardingState> {
    const owned = new Set(rows.userEquipmentIds);
    const slugById = new Map(rows.environments.map((e) => [e.id, e.slug]));
    const sprintDistance = profile.sprint_distance ?? null;
    return {
        first_name: profile.first_name ?? null,
        sport_id: profile.sport_id ?? null,
        sport_slug: profile.sport?.slug ?? null,
        athletic_group: rows.athleticGroup ?? ((profile.sport?.athletic_group ?? null) as AthleticGroup | null),
        season_phase: (profile.season_phase ?? null) as OnboardingState['season_phase'],
        competition_date: profile.competition_date ?? null,
        weekly_schedule: profile.weekly_schedule ?? { sessions: [], notes: null },
        environmentIds: rows.userEnvironmentIds,
        environmentSlugs: rows.userEnvironmentIds.map((id) => slugById.get(id)).filter((s): s is string => !!s),
        equipmentIds: rows.userEquipmentIds,
        // Der Prefill leitet die Auswahl als "Orts-Geräte minus Abwahl" ab: ohne diese
        // Liste würde jedes Gerät der Orte stillschweigend dazukommen
        deselectedEquipmentIds: [...new Set(rows.availableEquipmentIds)].filter((id) => !owned.has(id)),
        equipmentEnvironments: rows.equipmentEnvironments,
        dayEnvironments: ((profile.day_environments as OnboardingState['dayEnvironments'] | null) ?? []),
        pillarLevels: rows.pillarLevels,
        sprintClubAnswered: sprintDistance !== null,
        sprints_covered_by_club: profile.sprints_covered_by_club ?? false,
        sprint_distance: sprintDistance,
        preferred_workout_days: profile.preferred_workout_days ?? [],
        preferred_session_duration: profile.preferred_session_duration ?? null,
        preferred_day_durations: (profile.preferred_day_durations as OnboardingState['preferred_day_durations']) ?? null,
        schedule_notes: profile.schedule_notes ?? null,
        height_in_cm: profile.height_in_cm ?? null,
        weight_in_kg: profile.weight_in_kg ?? null,
        unit_system: profile.unit_system === 'imperial' ? 'imperial' : 'metric',
    };
}

/** Gleiche Abfragen wie usePlanWizardStore.initialize; wirft bei DB-Fehler. */
export async function loadPlanChatState(profile: UserProfile): Promise<Partial<OnboardingState>> {
    const [envsRes, userEnvsRes, userEquipRes, userEqEnvRes, pillarRes, sportRes] = await Promise.all([
        supabase.from('environments').select('id, slug'),
        supabase.from('user_environments').select('environment_id').eq('user_id', profile.id),
        supabase.from('user_equipments').select('equipment_id').eq('user_id', profile.id),
        (supabase as any).from('user_equipment_environments').select('equipment_id, environment_id').eq('user_id', profile.id),
        supabase.from('user_pillar_levels').select('level, categories(id, slug)').eq('user_id', profile.id),
        profile.sport_id
            ? supabase.from('sports').select('athletic_group').eq('id', profile.sport_id).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
    ]);
    for (const res of [envsRes, userEnvsRes, userEquipRes, userEqEnvRes, pillarRes, sportRes]) {
        if (res.error) throw res.error;
    }
    const userEnvironmentIds = (userEnvsRes.data ?? []).map((r) => r.environment_id);
    let availableEquipmentIds: string[] = [];
    if (userEnvironmentIds.length > 0) {
        const availRes = await supabase.from('environment_equipments').select('equipment_id').in('environment_id', userEnvironmentIds);
        if (availRes.error) throw availRes.error;
        availableEquipmentIds = [...new Set((availRes.data ?? []).map((r) => r.equipment_id))];
    }
    const pillarLevels: PillarLevel[] = (pillarRes.data ?? [])
        .filter((r: any) => r.categories)
        .map((r: any) => ({ categoryId: r.categories.id, slug: r.categories.slug, level: r.level }));
    return buildPlanChatState(profile, {
        environments: (envsRes.data ?? []).map((e) => ({ id: e.id, slug: e.slug })),
        userEnvironmentIds,
        userEquipmentIds: (userEquipRes.data ?? []).map((r) => r.equipment_id),
        equipmentEnvironments: (userEqEnvRes.data ?? []) as PlanChatRows['equipmentEnvironments'],
        pillarLevels,
        availableEquipmentIds,
        athleticGroup: (sportRes.data?.athletic_group ?? null) as AthleticGroup | null,
    });
}
