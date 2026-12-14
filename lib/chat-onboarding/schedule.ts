import { computeLoadProfile, maxWorkoutDays, MIN_WORKOUT_DAYS } from '@/lib/load-profile';
import type { PillarLevel } from '@/lib/pillar-budget';
import { extraSessionAllowance } from '@/lib/week-allocation';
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

/** Gleiche Grenzen wie workout-prefs-step: MIN_WORKOUT_DAYS … Workout-Cap + Session-Allowance. */
export function validateWorkoutDays(
    days: number[],
    weekly: WeeklySchedule,
    pillarLevels: PillarLevel[],
    sprintsCovered: boolean,
): { ok: true } | { ok: false; reason: 'too_few' | 'too_many'; min: number; max: number } {
    const loadProfile = computeLoadProfile(weekly.sessions).load_profile;
    const pillarLevelMap: Record<string, 1 | 2 | 3> = {};
    pillarLevels.forEach((l) => { pillarLevelMap[l.slug] = l.level; });
    const allowance = extraSessionAllowance({ loadProfile, pillarLevels: pillarLevelMap, sprintsCoveredByClub: sprintsCovered });
    const max = maxWorkoutDays(loadProfile) + allowance;
    const min = MIN_WORKOUT_DAYS;
    const count = new Set(days).size;
    if (count < min) return { ok: false, reason: 'too_few', min, max };
    if (count > max) return { ok: false, reason: 'too_many', min, max };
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
