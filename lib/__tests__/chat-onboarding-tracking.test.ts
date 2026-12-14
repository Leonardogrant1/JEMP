import {
    equipmentProps, phaseProps, sportIntensityProps, sportWeekProps, weekPlanProps, weeksUntil, workoutDaysProps, workoutDaysRejectedProps,
} from '@/lib/chat-onboarding/tracking';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

function fresh(patch: Partial<OnboardingState> = {}): OnboardingState {
    useOnboardingStore.getState().reset();
    return { ...useOnboardingStore.getState(), ...patch };
}

// Fußballer in der Saison: Di + Do Training, Sa Spiel
const soccer = () => fresh({
    sport_slug: 'soccer',
    weekly_schedule: {
        sessions: [
            { day_of_week: 2, type: 'team_training', intensity: 6 },
            { day_of_week: 4, type: 'team_training', intensity: 8 },
            { day_of_week: 6, type: 'game', intensity: 6 },
        ],
        notes: null,
    },
});

describe('chat onboarding tracking props', () => {
    it('sportWeekProps: splits training and game days and sets person properties', () => {
        const p = sportWeekProps(soccer());
        expect(p).toMatchObject({
            sport: 'soccer',
            training_days: [2, 4],
            training_days_count: 2,
            game_days: [6],
            game_days_count: 1,
            $set: { sport_sessions_per_week: 3 },
        });
        expect(['low', 'medium', 'high']).toContain(p.load_profile);
    });

    it('sportIntensityProps: only training days, counts changes from the default 6', () => {
        expect(sportIntensityProps(soccer())).toMatchObject({
            intensities: [6, 8],
            avg_intensity: 7,
            min_intensity: 6,
            max_intensity: 8,
            changed_from_default_count: 1,
        });
    });

    it('sportIntensityProps: no training days → nulls', () => {
        expect(sportIntensityProps(fresh())).toMatchObject({
            intensities: [],
            avg_intensity: null,
            min_intensity: null,
            max_intensity: null,
            changed_from_default_count: 0,
        });
    });

    it('equipmentProps: deselected never negative', () => {
        expect(equipmentProps('home', 'custom', 10, 4)).toEqual({
            environment: 'home', mode: 'custom', available_count: 10, selected_count: 4, deselected_count: 6,
        });
        expect(equipmentProps('gym', 'ok', 3, 5).deselected_count).toBe(0);
    });

    it('workoutDaysProps: overlap with sport days', () => {
        const s = { ...soccer(), preferred_workout_days: [4, 1, 6] };
        expect(workoutDaysProps(s)).toEqual({
            days: [1, 4, 6],
            days_count: 3,
            overlap_sport_days_count: 2,
            $set: { workout_days_per_week: 3 },
        });
    });

    it('workoutDaysRejectedProps', () => {
        expect(workoutDaysRejectedProps(5, 'too_many', 2, 3)).toEqual({ attempted_count: 5, reason: 'too_many', min: 2, max: 3 });
    });

    it('weekPlanProps: average, short session kept on sport days, environments', () => {
        const s = { ...soccer(), environmentIds: ['gym', 'home'] };
        const p = weekPlanProps(s, [
            { day: 1, minutes: 60, environmentId: 'gym' },
            { day: 4, minutes: 30, environmentId: 'home' },
            { day: 6, minutes: 45, environmentId: 'home' },
        ]);
        expect(p).toEqual({
            days_count: 3,
            durations: [60, 30, 45],
            avg_duration: 45,
            sport_day_sessions: 2,
            sport_day_short_kept: 1,
            multi_environment: true,
            environments_used: 2,
            $set: { avg_session_minutes: 45 },
        });
    });

    it('sportWeekProps carries the phase for breakdowns', () => {
        expect(sportWeekProps({ ...soccer(), season_phase: 'in_season' })).toMatchObject({
            season_phase: 'in_season', has_competition: false,
        });
    });

    it('phaseProps season: phase + person props, competition cleared', () => {
        expect(phaseProps({ ...soccer(), season_phase: 'off_season' }, 'season')).toEqual({
            phase_type: 'season',
            phase: 'off_season',
            sport: 'soccer',
            sport_kind: 'match',
            $set: { season_phase: 'off_season', has_competition: null, competition_date: null },
        });
    });

    it('phaseProps competition: date and weeks until the fight', () => {
        const now = new Date(2026, 11, 14);
        const s = fresh({ sport_slug: 'muay_thai', competition_date: '2027-02-08' });
        expect(phaseProps(s, 'competition', now)).toMatchObject({
            phase_type: 'competition',
            has_competition: true,
            competition_date: '2027-02-08',
            weeks_until_competition: 8,
            $set: { season_phase: null, has_competition: true, competition_date: '2027-02-08' },
        });
        expect(phaseProps(fresh({ sport_slug: 'muay_thai' }), 'competition', now)).toMatchObject({
            has_competition: false, competition_date: null, weeks_until_competition: null,
        });
    });

    it('weeksUntil: whole weeks, past dates → 0', () => {
        const now = new Date(2026, 11, 14, 18, 30);
        expect(weeksUntil('2026-12-20', now)).toBe(0);
        expect(weeksUntil('2026-12-21', now)).toBe(1);
        expect(weeksUntil('2026-12-01', now)).toBe(0);
    });
});
