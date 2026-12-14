import { buildCategoryLevels, unknownScore } from '@/lib/chat-onboarding/scores';
import { buildWeeklySchedule, isValidCompetitionDate, validateWorkoutDays } from '@/lib/chat-onboarding/schedule';
import { defaultEquipmentEnvironments } from '@/lib/chat-onboarding/equipment-environments';

describe('scores', () => {
    it('maps anchors, unknown and unasked categories', () => {
        expect(buildCategoryLevels(
            [{ id: 'a', slug: 'strength' }, { id: 'b', slug: 'mobility' }, { id: 'c', slug: 'sprints' }],
            { strength: 3, mobility: 'unknown' },
            'beginner',
        )).toEqual([
            { categoryId: 'a', slug: 'strength', score: 75 },
            { categoryId: 'b', slug: 'mobility', score: 25 },
            { categoryId: 'c', slug: 'sprints', score: 25 },
        ]);
    });
    it('unknownScore', () => {
        expect(unknownScore('beginner')).toBe(25);
        expect(unknownScore('intermediate')).toBe(45);
        expect(unknownScore('experienced')).toBe(60);
        expect(unknownScore(null)).toBe(45);
    });
});

describe('buildWeeklySchedule', () => {
    it('match: games and team training, sorted', () => {
        expect(buildWeeklySchedule([6, 2, 4], [6])).toEqual({
            sessions: [
                { day_of_week: 2, type: 'team_training', intensity: 6 },
                { day_of_week: 4, type: 'team_training', intensity: 6 },
                { day_of_week: 6, type: 'game', intensity: 6 },
            ],
            notes: null,
        });
    });
    it('every sport kind: competition → game, training → team_training (like classic)', () => {
        expect(buildWeeklySchedule([3, 5], [3]).sessions.map((x) => x.type)).toEqual(['game', 'team_training']);
    });
});

describe('validateWorkoutDays', () => {
    const empty = buildWeeklySchedule([], []);
    it('too few', () => {
        expect(validateWorkoutDays([1], empty, [], false)).toMatchObject({ ok: false, reason: 'too_few' });
    });
    it('ok within bounds', () => {
        expect(validateWorkoutDays([1, 3], empty, [], false)).toEqual({ ok: true });
    });
    it('too many', () => {
        const r = validateWorkoutDays([1, 2, 3, 4, 5, 6, 7], buildWeeklySchedule([1, 2, 3, 4, 5, 6, 7], []), [], false);
        expect(r).toMatchObject({ ok: false, reason: 'too_many' });
    });
});

describe('isValidCompetitionDate', () => {
    const today = new Date('2026-12-13');
    it('bounds', () => {
        expect(isValidCompetitionDate('2026-12-01', today)).toBe(false);
        expect(isValidCompetitionDate('2028-01-01', today)).toBe(false);
        expect(isValidCompetitionDate('2027-02-01', today)).toBe(true);
        expect(isValidCompetitionDate('2026-12-13', today)).toBe(true);
        expect(isValidCompetitionDate('garbage', today)).toBe(false);
    });
});

describe('defaultEquipmentEnvironments', () => {
    const rows = [
        { environment_id: 'gym', equipment_id: 'dumbbell' },
        { environment_id: 'home', equipment_id: 'dumbbell' },
        { environment_id: 'gym', equipment_id: 'barbell' },
        { environment_id: 'park', equipment_id: 'bar' },
    ];
    it('empty for single env', () => {
        expect(defaultEquipmentEnvironments(rows, ['dumbbell'], ['gym'])).toEqual([]);
    });
    it('maps to every compatible selected env', () => {
        expect(defaultEquipmentEnvironments(rows, ['dumbbell', 'barbell'], ['gym', 'home'])).toEqual([
            { equipment_id: 'dumbbell', environment_id: 'gym' },
            { equipment_id: 'dumbbell', environment_id: 'home' },
            { equipment_id: 'barbell', environment_id: 'gym' },
        ]);
    });
});
