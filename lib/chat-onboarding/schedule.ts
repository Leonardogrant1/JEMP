import {
    gameDaysOf, maxUsableDays, minWorkoutDays, planDays,
    type DayPlanInput, type DropPosition, type PillarLevels,
} from '@/externals/jemp-temporal-worker/src/plan-generation/day-plan';
import { computeLoadProfile } from '@/lib/load-profile';
import type { PillarLevel } from '@/lib/pillar-budget';
import type { WeeklySchedule, WeeklyScheduleSession } from '@/types/user-data';

/** Default-Intensität eines neuen Sport-Tags, wie im sport-day-editor (jeder Typ). */
export const SPORT_DAY_INTENSITY = 6;
export const INTENSITY_MIN = 1;
export const INTENSITY_MAX = 10;

export function clampIntensity(v: number): number {
    return Math.min(INTENSITY_MAX, Math.max(INTENSITY_MIN, Math.round(v)));
}

/**
 * Gleiche Session-Typen wie der klassische Flow (sport-day-editor/getSessionTypes):
 * Training → 'team_training', Wettkampf → 'game' — für jede Sportart-Art. Die
 * Art (Spiel/Kampf/Wettkampf) steckt nur in der Chat-Copy, nicht im Typ.
 * Intensität: bleibt pro Tag erhalten, solange der Typ gleich bleibt; neue Tage
 * und Typwechsel starten mit 6 (Spiele haben keinen Regler).
 */
export function buildWeeklySchedule(
    days: number[],
    competitionDays: number[],
    previous: WeeklyScheduleSession[] = [],
): WeeklySchedule {
    const competition = new Set(competitionDays);
    const sessions: WeeklyScheduleSession[] = [...days]
        .sort((a, b) => a - b)
        .map((day) => {
            const type: WeeklyScheduleSession['type'] = competition.has(day) ? 'game' : 'team_training';
            const prev = previous.find((p) => p.day_of_week === day && p.type === type);
            return { day_of_week: day, type, intensity: prev?.intensity ?? SPORT_DAY_INTENSITY };
        });
    return { sessions, notes: null };
}

type DayPlanBase = Omit<DayPlanInput, 'available_days'>;

function dayPlanBase(weekly: WeeklySchedule, pillarLevels: PillarLevel[], sprintsCovered: boolean): DayPlanBase {
    return {
        weekly_schedule: { sessions: weekly.sessions },
        load_profile: computeLoadProfile(weekly.sessions).load_profile,
        pillar_levels: Object.fromEntries(pillarLevels.map((l) => [l.slug, l.level])) as PillarLevels,
        sprints_covered_by_club: sprintsCovered,
        // Dauern ändern nie, ob ein Tag gestrichen wird (Test: chat-onboarding-logic)
        session_minutes: 60,
    };
}

export type WorkoutDayLimits = { min: number; max: number; locked: number[] };

function limitsOf(base: DayPlanBase): WorkoutDayLimits {
    const max = maxUsableDays(base);
    return { min: Math.min(minWorkoutDays(base.load_profile), max), max, locked: gameDaysOf(base.weekly_schedule) };
}

/** Grenzen der Tage-Wahl aus der Generator-Vorschau; locked = Spiel- und Turniertage. */
export function workoutDayLimits(weekly: WeeklySchedule, pillarLevels: PillarLevel[], sprintsCovered: boolean): WorkoutDayLimits {
    return limitsOf(dayPlanBase(weekly, pillarLevels, sprintsCovered));
}

export type WorkoutDaysRejection = { ok: false; min: number; max: number } & (
    | { reason: 'no_free_day' | 'too_few' | 'too_many' }
    | { reason: 'locked_day'; day: number }
    | { reason: 'dropped'; day: number; position: DropPosition }
);

/** ok = der Generator plant genau diese Tage und streicht keinen. */
export function validateWorkoutDays(
    days: number[],
    weekly: WeeklySchedule,
    pillarLevels: PillarLevel[],
    sprintsCovered: boolean,
): { ok: true } | WorkoutDaysRejection {
    const base = dayPlanBase(weekly, pillarLevels, sprintsCovered);
    const { min, max, locked } = limitsOf(base);
    const selected = [...new Set(days)].sort((a, b) => a - b);
    if (max === 0) return { ok: false, reason: 'no_free_day', min, max };
    const lockedDay = selected.find((d) => locked.includes(d));
    if (lockedDay !== undefined) return { ok: false, reason: 'locked_day', day: lockedDay, min, max };
    if (selected.length < min) return { ok: false, reason: 'too_few', min, max };
    if (selected.length > max) return { ok: false, reason: 'too_many', min, max };
    for (const d of planDays({ ...base, available_days: selected }).dropped) {
        if (d.reason === 'load_limit') return { ok: false, reason: 'dropped', day: d.day_of_week, position: d.position, min, max };
    }
    return { ok: true };
}

/** today ≤ d ≤ today + 12 Monate (datumsgenau, ISO YYYY-MM-DD). */
export function isValidCompetitionDate(iso: string, today: Date): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const d = Date.parse(`${iso}T00:00:00Z`);
    if (Number.isNaN(d)) return false;
    const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 12);
    return d >= start && d <= end.getTime();
}
