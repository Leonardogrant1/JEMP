import { validateWorkoutDays } from '@/lib/chat-onboarding/schedule';
import type { OnboardingState } from '@/stores/onboarding-store';

export const PLAN_TOPICS = ['sport_week', 'locations', 'focus', 'schedule', 'body', 'injuries'] as const;
export type PlanTopic = typeof PLAN_TOPICS[number];

/** Chat-Knoten je Thema (jeder Knoten gehört zu höchstens einem Thema). */
export const TOPIC_NODES: Record<PlanTopic, readonly string[]> = {
    sport_week: ['phase', 'game_days', 'sport_days', 'sport_intensity'],
    locations: ['environment', 'equipment_gym', 'equipment_home', 'equipment_outdoor'],
    focus: ['pillars', 'pillars_edit', 'sprint_club', 'sprint_distance'],
    schedule: ['workout_days', 'week_plan'],
    body: ['height', 'weight'],
    injuries: ['injuries', 'injuries_confirm'],
};

export function topicOf(nodeId: string): PlanTopic | null {
    return PLAN_TOPICS.find((t) => TOPIC_NODES[t].includes(nodeId)) ?? null;
}

/** Trainingstage passen nicht mehr zur (neuen) Sportwoche (Spieltag, Limit, Lage) — gleiche Prüfung wie im Chat-Onboarding. */
export function scheduleInvalid(s: OnboardingState): boolean {
    return !validateWorkoutDays(
        s.preferred_workout_days ?? [],
        s.weekly_schedule,
        s.pillarLevels,
        s.sprints_covered_by_club ?? false,
    ).ok;
}

/** Mehrere Orte gewählt, aber mindestens ein Trainingstag ohne Ort in den aktuellen Orten. */
export function weekPlanNeedsLocations(s: OnboardingState): boolean {
    if (s.environmentIds.length <= 1) return false;
    // preferred_workout_days SIND die Athletik-Tage — sie dürfen mit Sporttagen zusammenfallen
    return (s.preferred_workout_days ?? []).some((day) => !s.dayEnvironments.some(
        (d) => d.day_of_week === day && s.environmentIds.includes(d.environment_id),
    ));
}

/**
 * Versteckt Knoten, deren Thema nicht gewählt ist. topics === null: nichts versteckt
 * (Keep-Ja-Pfad löst das über `keep` selbst). Ausnahmen: Zeitplan-Knoten erscheinen
 * bei ungültigem Plan; week_plan zusätzlich, wenn neue Orte Tage ohne Ort hinterlassen.
 */
export function planNodeHidden(nodeId: string, topics: readonly PlanTopic[] | null, s: OnboardingState): boolean {
    if (topics === null) return false;
    const topic = topicOf(nodeId);
    if (topic === null) return false;
    if (topics.includes(topic)) return false;
    if ((nodeId === 'workout_days' || nodeId === 'week_plan') && scheduleInvalid(s)) return false;
    if (nodeId === 'week_plan' && topics.includes('locations') && weekPlanNeedsLocations(s)) return false;
    return true;
}
