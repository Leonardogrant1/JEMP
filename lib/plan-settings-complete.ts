import { validateWorkoutDays } from '@/lib/chat-onboarding/schedule';
import type { PillarLevel } from '@/lib/pillar-budget';
import type { UserProfile } from '@/providers/current-user-provider';
import { supabase } from '@/services/supabase/client';
import type { WeeklySchedule } from '@/types/user-data';

// Prüft, ob alle für die Plan-Generierung nötigen Einstellungen vorliegen
// (Trainingstage, Dauer, Umgebungen, Säulen-Stufen) — fehlt etwas,
// muss der User durch den Wizard statt direkt zu generieren. Trainingstage,
// die der Generator streichen würde (Spieltag, Limit), gelten als unvollständig.
// user_targeted_categories ist hier bewusst KEIN Kriterium: der neue
// Onboarding-/Wizard-Flow schreibt die Tabelle nicht mehr (Legacy-Goals),
// der Worker behandelt sie als optional.
export async function hasCompletePlanSettings(profile: UserProfile): Promise<boolean> {
    if (!profile.preferred_workout_days?.length) return false;
    if (!profile.preferred_session_duration) return false;

    const [envs, pillars] = await Promise.all([
        supabase.from('user_environments').select('*', { count: 'exact', head: true }).eq('user_id', profile.id),
        supabase.from('user_pillar_levels').select('level, set_by_wizard, categories(id, slug)').eq('user_id', profile.id),
    ]);
    if ((envs.count ?? 0) === 0) return false;
    // §6.5: ohne wizard-gesetzte Säulen bliebe der User auf v1 — Bestands-
    // user werden so beim ersten Generieren einmalig in den Wizard geroutet
    // (der Worker zählt ebenfalls nur diese Zeilen)
    const rows = (pillars.data ?? []).filter((r) => r.set_by_wizard);
    if (rows.length === 0) return false;

    const levels: PillarLevel[] = rows.flatMap((r) => (r.categories
        ? [{ categoryId: r.categories.id, slug: r.categories.slug, level: r.level as PillarLevel['level'] }]
        : []));
    return validateWorkoutDays(
        profile.preferred_workout_days,
        (profile.weekly_schedule as WeeklySchedule | null) ?? { sessions: [], notes: null },
        levels,
        profile.sprints_covered_by_club ?? false,
    ).ok;
}
