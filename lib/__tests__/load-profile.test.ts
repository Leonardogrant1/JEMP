import { workoutDayLimits } from '@/lib/chat-onboarding/schedule';
import { computeLoadProfile } from '@/lib/load-profile';
import { WeeklyScheduleSession } from '@/types/user-data';

function session(day_of_week: number, intensity: number): WeeklyScheduleSession {
    return { day_of_week: day_of_week as WeeklyScheduleSession['day_of_week'], type: 'team_training', intensity };
}

describe('Belastung → Obergrenze der Trainingstage', () => {
    it.each([
        ['ohne Sport-Termine', [], 'low', 5],
        ['zwei Trainings', [session(2, 6), session(4, 6)], 'medium', 3],
        ['drei harte Trainings', [session(1, 9), session(3, 9), session(5, 9)], 'high', 2],
    ] as const)('%s', (_name, sessions, profile, max) => {
        expect(computeLoadProfile([...sessions]).load_profile).toBe(profile);
        expect(workoutDayLimits({ sessions: [...sessions], notes: null }, [], false).max).toBe(max);
    });
});
