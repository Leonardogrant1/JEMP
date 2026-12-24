import { buildCategoryLevels, unknownScore } from '@/lib/chat-onboarding/scores';
import { buildWeeklySchedule, isValidCompetitionDate, validateWorkoutDays, workoutDayLimits } from '@/lib/chat-onboarding/schedule';
import { nextSelection, sportWeekNodeId, workoutDaysCoachLines, workoutDaysErrorText } from '@/lib/chat-onboarding/workout-days';
import { planDays } from '@/externals/jemp-temporal-worker/src/plan-generation/day-plan';
import type { PillarLevel } from '@/lib/pillar-budget';
import type { OnboardingState } from '@/stores/onboarding-store';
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

const level = (slug: string, l: 1 | 2 | 3) => ({ categoryId: slug, slug, level: l }) as PillarLevel;
// 15-Jähriger: Verein Mo/Di/Mi/Fr, Spiele Sa+So → Belastung hoch
const teen = buildWeeklySchedule([1, 2, 3, 5, 6, 7], [6, 7]);
// Sprint-Fokus: Verein Di/Do leicht, Spiele Sa+So → Belastung mittel
const sprintWeek = buildWeeklySchedule([2, 4, 6, 7], [6, 7], [
    { day_of_week: 2, type: 'team_training', intensity: 4 },
    { day_of_week: 4, type: 'team_training', intensity: 4 },
]);
const allGames = buildWeeklySchedule([1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]);

describe('Spieltag-Sperre', () => {
    it('15-Jähriger: Spieltage gesperrt, 1–2 Tage', () => {
        const p = [level('strength', 2)];
        expect(workoutDayLimits(teen, p, false)).toEqual({ min: 1, max: 2, locked: [6, 7] });
        expect(validateWorkoutDays([1, 6], teen, p, false)).toEqual({ ok: false, reason: 'locked_day', day: 6, min: 1, max: 2 });
        expect(validateWorkoutDays([], teen, p, false)).toMatchObject({ reason: 'too_few' });
        expect(validateWorkoutDays([1], teen, p, false)).toEqual({ ok: true });
        expect(validateWorkoutDays([1, 4], teen, p, false)).toEqual({ ok: true });
        expect(validateWorkoutDays([1, 2, 4], teen, p, false)).toEqual({ ok: false, reason: 'too_many', min: 1, max: 2 });
    });
    it('Sprint-Fokus: 4 Tage gehen, wenn ein Sprint-Tag Platz hat', () => {
        const p = [level('sprints', 2)];
        expect(workoutDayLimits(sprintWeek, p, false)).toEqual({ min: 2, max: 4, locked: [6, 7] });
        expect(validateWorkoutDays([1, 3, 4, 5], sprintWeek, p, false)).toEqual({ ok: true });
    });
    it('dropped: Zahl passt, aber die Lage nicht', () => {
        // Spiele Mi+So, Belastung hoch: nur Do liegt ≥ 3 Tage vor einem Spiel
        const w = buildWeeklySchedule([1, 2, 3, 7], [3, 7]);
        const p = [level('sprints', 3)];
        expect(workoutDayLimits(w, p, false)).toEqual({ min: 1, max: 3, locked: [3, 7] });
        expect(validateWorkoutDays([1, 4, 5], w, p, false)).toEqual({ ok: true });
        expect(validateWorkoutDays([1, 2, 6], w, p, false)).toEqual({ ok: false, reason: 'dropped', day: 2, position: 'md1', min: 1, max: 3 });
    });
    it('kein freier Tag', () => {
        expect(workoutDayLimits(allGames, [], false)).toEqual({ min: 0, max: 0, locked: [1, 2, 3, 4, 5, 6, 7] });
        expect(validateWorkoutDays([], allGames, [], false)).toEqual({ ok: false, reason: 'no_free_day', min: 0, max: 0 });
    });
    it('nur ein freier Tag: min sinkt mit', () => {
        expect(workoutDayLimits(buildWeeklySchedule([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]), [], false)).toMatchObject({ min: 1, max: 1 });
    });
    it('leere Woche: nichts gesperrt, Cap plus Sprint-Tag', () => {
        expect(workoutDayLimits(buildWeeklySchedule([], []), [level('sprints', 2)], false)).toEqual({ min: 2, max: 6, locked: [] });
    });
    it('Tagesdauern ändern nie, OB etwas gestrichen wird', () => {
        const subsets = Array.from({ length: 127 }, (_, m) => [1, 2, 3, 4, 5, 6, 7].filter((_d, i) => (m + 1) & (1 << i)));
        const weeks = [[], [6], [6, 7], [3, 7], [2, 4, 6], [3, 6]].map((g) => buildWeeklySchedule(g, g));
        const minuteSets = [[30, 90, 30, 90, 30, 90, 30], [90, 30, 45, 60, 90, 30, 45], [90, 80, 70, 60, 50, 40, 30]];
        const pillars = [{}, { sprints: 2 }, { sprints: 3 }, { conditioning: 3 }, { sprints: 2, conditioning: 3 }, { sprints: 3, conditioning: 3 }] as const;
        for (const weekly of weeks) for (const load of ['low', 'medium', 'high'] as const) for (const pillar_levels of pillars) for (const available_days of subsets) {
            const input = { available_days, weekly_schedule: weekly, load_profile: load, pillar_levels, sprints_covered_by_club: false, session_minutes: 60 };
            const plain = planDays(input).dropped.length;
            for (const m of minuteSets) {
                const got = planDays({ ...input, day_minutes: m.map((minutes, i) => ({ day_of_week: i + 1, minutes })) }).dropped.length;
                if (got !== plain) throw new Error(JSON.stringify({ input, m, got, plain }));
            }
        }
    });
});

describe('Tag-Picker und Coach', () => {
    const t = ((k: string, o?: object) => (o ? `${k} ${JSON.stringify(o)}` : k)) as never;
    const state = (weekly: OnboardingState['weekly_schedule'], patch: Partial<OnboardingState> = {}) => ({
        weekly_schedule: weekly, pillarLevels: [], sprints_covered_by_club: false,
        sport_slug: 'basketball', athletic_group: 'team', season_phase: 'in_season', ...patch,
    }) as unknown as OnboardingState;

    it('nextSelection: Sperre, Obergrenze, Abwählen', () => {
        expect(nextSelection([1], 6, [6], 2)).toEqual({ next: [1], limitHit: false });
        expect(nextSelection([4], 1, [6], 2)).toEqual({ next: [1, 4], limitHit: false });
        expect(nextSelection([1, 4], 5, [6], 2)).toEqual({ next: [1, 4], limitHit: true });
        expect(nextSelection([1, 2, 4], 2, [6], 2)).toEqual({ next: [1, 4], limitHit: false });
        expect(nextSelection([1, 2, 3], 4, [])).toEqual({ next: [1, 2, 3, 4], limitHit: false });
    });
    it('Coach: 15-Jähriger', () => {
        expect(workoutDaysCoachLines(state(teen), t)).toEqual([
            'chat_onboarding.workout_question {"min":1,"max":2}',
            'chat_onboarding.workout_marks_training chat_onboarding.workout_games_locked',
            'chat_onboarding.workout_load_limit {"max":2}',
        ]);
    });
    it('Coach: leere Woche nur die Frage', () => {
        expect(workoutDaysCoachLines(state(buildWeeklySchedule([], [])), t)).toEqual(['chat_onboarding.workout_question {"min":2,"max":5}']);
    });
    it('Coach: kein freier Tag', () => {
        expect(workoutDaysCoachLines(state(allGames), t)).toEqual(['chat_onboarding.workout_no_free_day']);
    });
    it('Fehlertexte nach Grund und Lage', () => {
        const day = (d: number) => `T${d}`;
        const b = { ok: false as const, min: 1, max: 2 };
        expect(workoutDaysErrorText({ ...b, reason: 'locked_day', day: 6 }, day, t)).toBe('chat_onboarding.workout_locked_day {"day":"T6"}');
        expect(workoutDaysErrorText({ ...b, reason: 'dropped', day: 2, position: 'md2' }, day, t)).toBe('chat_onboarding.workout_dropped_near_game {"day":"T2"}');
        expect(workoutDaysErrorText({ ...b, reason: 'dropped', day: 2, position: 'adjacent' }, day, t)).toBe('chat_onboarding.workout_dropped_load {"day":"T2"}');
        expect(workoutDaysErrorText({ ...b, reason: 'too_many' }, day, t)).toBe('chat_onboarding.workout_too_many {"max":2}');
        expect(workoutDaysErrorText({ ...b, max: 1, reason: 'too_many' }, day, t)).toBe('chat_onboarding.workout_limit_reached_one');
    });
    it('Rücksprung zur Sport-Woche', () => {
        expect(sportWeekNodeId(state(allGames))).toBe('game_days');
        // Ohne laufende Saison (oder nie gefragt) erst die Phase: sport_days würde alle Spiele löschen
        expect(sportWeekNodeId(state(allGames, { season_phase: null }))).toBe('phase');
        expect(sportWeekNodeId(state(allGames, { sport_slug: 'boxing', athletic_group: 'combat' as never, season_phase: null }))).toBe('sport_days');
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
