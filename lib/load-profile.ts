import { computeLoadProfile, MIN_WORKOUT_DAYS, WORKOUT_DAY_CAP } from '@/externals/jemp-temporal-worker/src/plan-generation/day-plan';
import type { LoadProfile } from '@/types/user-data';

// Eigene Trainingstage sind supplementär zum Vereinssport: mehr Wochenbelastung
// durch Team-Training/Spiele → weniger zusätzliche Einheiten sinnvoll
export { computeLoadProfile, MIN_WORKOUT_DAYS };

export function maxWorkoutDays(profile: LoadProfile): number {
    return WORKOUT_DAY_CAP[profile];
}
