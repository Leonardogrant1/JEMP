import { decidePlanEntry } from '@/lib/plan-chat/entry';
import {
    PLAN_TOPICS, planNodeHidden, scheduleInvalid, TOPIC_NODES, topicOf, weekPlanNeedsLocations,
} from '@/lib/plan-chat/topics';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

function fresh(patch: Partial<OnboardingState> = {}): OnboardingState {
    useOnboardingStore.getState().reset();
    return { ...useOnboardingStore.getState(), ...patch };
}

const week = (intensity: number) => ({
    sessions: [
        { day_of_week: 2, type: 'team_training' as const, intensity },
        { day_of_week: 3, type: 'team_training' as const, intensity },
        { day_of_week: 4, type: 'team_training' as const, intensity },
        { day_of_week: 6, type: 'game' as const, intensity: 6 },
    ],
    notes: null,
});

// Fußballer: leichte Woche (low → bis 5 Tage), nach schwerer Woche (high → max 2)
const soccer = (days: number[], intensity: number) => fresh({
    sport_slug: 'soccer',
    preferred_workout_days: days,
    weekly_schedule: week(intensity),
});

describe('plan chat topics', () => {
    it('PLAN_TOPICS in verbindlicher Reihenfolge, jeder Knoten gehört genau einem Thema', () => {
        expect(PLAN_TOPICS).toEqual(['sport_week', 'locations', 'focus', 'schedule', 'body', 'injuries']);
        const all = PLAN_TOPICS.flatMap((t) => TOPIC_NODES[t]);
        expect(new Set(all).size).toBe(all.length);
        expect(TOPIC_NODES.injuries).toEqual(['injuries', 'injuries_confirm']);
    });

    it('topicOf', () => {
        expect(topicOf('sport_intensity')).toBe('sport_week');
        expect(topicOf('keep')).toBeNull();
    });

    it('decidePlanEntry: incomplete schlägt alles', () => {
        expect(decidePlanEntry({ complete: false, hasPlan: true })).toBe('incomplete');
        expect(decidePlanEntry({ complete: true, hasPlan: true })).toBe('returning');
        expect(decidePlanEntry({ complete: true, hasPlan: false })).toBe('start');
    });

    it('planNodeHidden: Thema nicht gewählt → versteckt', () => {
        const s = fresh();
        expect(planNodeHidden('environment', ['body'], s)).toBe(true);
        expect(planNodeHidden('environment', ['locations'], s)).toBe(false);
        expect(planNodeHidden('keep', ['body'], s)).toBe(false);
        expect(planNodeHidden('environment', null, s)).toBe(false);
    });

    it('workout_days erscheint, wenn der Wochenplan nach neuer Sportwoche ungültig wird', () => {
        const heavy = soccer([1, 2, 5, 7], 9);
        expect(scheduleInvalid(heavy)).toBe(true);
        expect(planNodeHidden('workout_days', ['sport_week'], heavy)).toBe(false);
        expect(planNodeHidden('week_plan', ['sport_week'], heavy)).toBe(false);
    });

    it('workout_days bleibt versteckt, wenn der Plan gültig ist', () => {
        const ok = soccer([1, 5], 9);
        expect(scheduleInvalid(ok)).toBe(false);
        expect(planNodeHidden('workout_days', ['sport_week'], ok)).toBe(true);
        expect(scheduleInvalid(soccer([1, 5, 7], 2))).toBe(false);
    });

    it('week_plan: Orte gewählt, Athletik-Tag ohne Ort → erscheint', () => {
        const base = { preferred_workout_days: [1, 5], weekly_schedule: week(2) };
        const two = fresh({
            ...base,
            environmentIds: ['gym', 'home'],
            dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }],
        });
        expect(weekPlanNeedsLocations(two)).toBe(true);
        expect(planNodeHidden('week_plan', ['locations'], two)).toBe(false);

        const one = fresh({ ...base, environmentIds: ['gym'], dayEnvironments: [] });
        expect(weekPlanNeedsLocations(one)).toBe(false);
        expect(planNodeHidden('week_plan', ['locations'], one)).toBe(true);

        // Eintrag in einem nicht mehr gewählten Ort zählt nicht
        const stale = fresh({
            ...base,
            environmentIds: ['gym', 'home'],
            dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }, { day_of_week: 5, environment_id: 'old' }],
        });
        expect(weekPlanNeedsLocations(stale)).toBe(true);
        const full = fresh({
            ...base,
            environmentIds: ['gym', 'home'],
            dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }, { day_of_week: 5, environment_id: 'home' }],
        });
        expect(weekPlanNeedsLocations(full)).toBe(false);
    });

    it('week_plan: Trainingstag auf einem Sporttag braucht trotzdem einen Ort', () => {
        const s = fresh({
            preferred_workout_days: [2],
            weekly_schedule: week(2),
            environmentIds: ['gym', 'home'],
            dayEnvironments: [],
        });
        expect(weekPlanNeedsLocations(s)).toBe(true);
    });
});
