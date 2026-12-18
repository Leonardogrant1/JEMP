// Schreibt die Plan-Chat-Auswahl zurück (ersetzt usePlanWizardStore.generate
// für den Chat-Pfad). Jeder Schritt wirft bei Fehler — nie still schlucken.
import { dayEnvironmentsForProfile, envRefs } from '@/lib/day-environments';
import { computeLoadProfile } from '@/lib/load-profile';
import { supabase } from '@/services/supabase/client';
import type { OnboardingState } from '@/stores/onboarding-store';

type SaveArgs = { previousNotes: string | null; injuriesConfirmed: boolean };

/** Rein: Profil-Update wie Wizard-generate Schritt 6, plus Phase/Datum/Körperwerte. */
export function buildProfileUpdate(s: OnboardingState, a: SaveArgs): Record<string, unknown> {
    const sessions = s.weekly_schedule?.sessions ?? [];
    const { load_score, load_profile } = computeLoadProfile(sessions);
    const newNotes = (s.schedule_notes ?? '').trim() || null;
    // null, undefined und leer gelten als gleich
    const notesChanged = (a.previousNotes ?? '').trim() !== (newNotes ?? '');
    return {
        ...((s.weight_in_kg ?? 0) > 0 && { weight_in_kg: s.weight_in_kg }),
        ...((s.height_in_cm ?? 0) > 0 && { height_in_cm: s.height_in_cm }),
        preferred_workout_days: [...s.preferred_workout_days].sort((x, y) => x - y),
        // Dauer pro Tag im Tag-Editor; die globale Dauer ist Fallback
        preferred_session_duration: s.preferred_session_duration ?? '60min',
        schedule_notes: newNotes,
        sprints_covered_by_club: s.sprints_covered_by_club,
        sprint_distance: s.sprint_distance,
        preferred_day_durations: s.preferred_day_durations && s.preferred_day_durations.length > 0
            ? s.preferred_day_durations : null,
        weekly_schedule: { sessions, notes: null },
        // Jeder Trainingstag bekommt einen Ort (18.12.) — auch ohne Wahl im Chat
        day_environments: dayEnvironmentsForProfile(
            s.preferred_workout_days, s.dayEnvironments, envRefs(s.environmentIds, s.environmentSlugs)),
        season_phase: s.season_phase,
        competition_date: s.competition_date,
        load_score,
        load_profile,
        ...(notesChanged && !a.injuriesConfirmed && { injury_extraction_status: 'pending' }),
    };
}

export async function savePlanChatSettings(
    s: OnboardingState,
    a: SaveArgs & { profileId: string },
): Promise<void> {
    const userId = a.profileId;

    const envDel = await supabase.from('user_environments').delete().eq('user_id', userId);
    if (envDel.error) throw envDel.error;
    if (s.environmentIds.length > 0) {
        const { error } = await supabase.from('user_environments').insert(
            s.environmentIds.map((environment_id) => ({ user_id: userId, environment_id })),
        );
        if (error) throw error;
    }

    // Zuordnung VOR den Geräten und nacheinander löschen (Deadlock 14.12.)
    const eqEnvDel = await (supabase as any).from('user_equipment_environments').delete().eq('user_id', userId);
    if (eqEnvDel.error) throw eqEnvDel.error;
    const eqDel = await supabase.from('user_equipments').delete().eq('user_id', userId);
    if (eqDel.error) throw eqDel.error;
    if (s.equipmentIds.length > 0) {
        const { error } = await supabase.from('user_equipments').insert(
            s.equipmentIds.map((equipment_id) => ({ user_id: userId, equipment_id })),
        );
        if (error) throw error;
    }
    const owned = new Set(s.equipmentIds);
    const eqEnvRows = s.equipmentEnvironments
        .filter((m) => owned.has(m.equipment_id))
        .map((m) => ({ user_id: userId, equipment_id: m.equipment_id, environment_id: m.environment_id }));
    if (eqEnvRows.length > 0) {
        const { error } = await (supabase as any).from('user_equipment_environments').insert(eqEnvRows);
        if (error) throw error;
    }

    // set_by_wizard schaltet auf v2 — Fehler hier dürfen nicht still bleiben
    if (s.pillarLevels.length > 0) {
        const { error: delErr } = await supabase.from('user_pillar_levels').delete().eq('user_id', userId);
        if (delErr) throw delErr;
        const { error: insErr } = await supabase.from('user_pillar_levels').insert(
            s.pillarLevels.map(({ categoryId, level }) => ({ user_id: userId, category_id: categoryId, level, set_by_wizard: true })),
        );
        if (insErr) throw insErr;
    }

    const { error } = await supabase.from('user_profiles').update(buildProfileUpdate(s, a) as any).eq('id', userId);
    if (error) throw error;
}
