// App-Hülle um die geteilte Tag-Entscheidung des Generators (day-plan.ts, importfrei):
// gerechnet wird nur dort, damit der Tage-Step keine Woche verspricht, die niemand baut.
import {
    allocateDays, effectiveSpeedLevel, MIN_WORKOUT_DAYS, WORKOUT_DAY_CAP,
    type LoadProfile, type PillarLevels, type SpeedCarrier,
} from '@/externals/jemp-temporal-worker/src/plan-generation/day-plan';

export { MIN_WORKOUT_DAYS, WORKOUT_DAY_CAP };

export type AllocationInput = {
    availableDayCount: number;
    loadProfile: LoadProfile;
    pillarLevels: Partial<Record<string, 1 | 2 | 3>>;
    sprintsCoveredByClub: boolean;
};

export type WeekComposition = {
    workouts: number;
    speedDays: number;
    conditioningDay: boolean;
    mobilityDay: boolean;
    carrier: SpeedCarrier;
};

export function computeWeekComposition(input: AllocationInput): WeekComposition {
    const a = allocateDays({
        available_days: Array.from({ length: input.availableDayCount }, (_, i) => i + 1),
        weekly_schedule: { sessions: [] },
        load_profile: input.loadProfile,
        pillar_levels: input.pillarLevels as PillarLevels,
        sprints_covered_by_club: input.sprintsCoveredByClub,
        session_minutes: 60, // ohne Einfluss auf die Zahl der Tage
    });
    return {
        workouts: a.workouts,
        speedDays: a.speed_days,
        conditioningDay: a.conditioning_day,
        mobilityDay: a.mobility_day,
        carrier: a.carrier,
    };
}

/** Hinweis-Bedingung für die Tage-Wahl (QA 18.10.): Sprint-/COD-Fokus
 *  (Level >= 2), aber die gewählte Woche ergibt keine eigene Speed-Session —
 *  der Fokus läuft dann nur als Mikro-Dosis im Warmup. */
export function speedFocusWithoutSpeedDay(input: AllocationInput): boolean {
    if (effectiveSpeedLevel(input.pillarLevels as PillarLevels, input.sprintsCoveredByClub) < 2) return false;
    return computeWeekComposition(input).speedDays === 0;
}

/** Review fix I4 (Spec §3.1): Wie viele Tage ÜBER dem Workout-Cap darf der
 *  User anbieten, damit Speed-/Conditioning-Sessions überhaupt entstehen
 *  können? Macht die Überschuss-Zustände der Zuteilung im UI erreichbar. */
export function extraSessionAllowance(input: Omit<AllocationInput, 'availableDayCount'>): number {
    const speedLevel = effectiveSpeedLevel(input.pillarLevels as PillarLevels, input.sprintsCoveredByClub);
    const speedExtra = speedLevel === 3 ? 2 : speedLevel === 2 ? 1 : 0;
    const condLevel = input.pillarLevels.conditioning ?? 0;
    const condExtra = (condLevel === 3 || (condLevel === 2 && input.loadProfile === 'low')) ? 1 : 0;
    return speedExtra + condExtra;
}
