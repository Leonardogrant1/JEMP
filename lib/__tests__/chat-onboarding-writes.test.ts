import { resolveSportMapping } from '@/lib/sport-mapping';
import {
    asksGameDays, envEquipmentPrefill, trainingDaysOf, weekPlanDefaults, writeBirthDate, writeEnvEquipment, writeGameDays,
    writeEnvironments, writeExperience, writeHeight, writeLevel, writePhase, writePillarsEdit, writeSport,
    writeSportDays, writeSportIntensities, writeSportUnmatched, writeWeekPlan, writeWeight, writeWorkoutDays,
} from '@/lib/chat-onboarding/writes';
import { formatBirthDate, pillarSummary } from '@/lib/chat-onboarding/answer-labels';
import { budgetSpent, pillarBudget } from '@/lib/pillar-budget';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';

// jest hebt jest.mock über die Imports
jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

function fresh(patch: Partial<OnboardingState> = {}): OnboardingState {
    useOnboardingStore.getState().reset();
    return { ...useOnboardingStore.getState(), ...patch };
}

const apply = (s: OnboardingState, p: Partial<OnboardingState>): OnboardingState => ({ ...s, ...p });

const CATEGORIES = [
    { id: 'c-str', slug: 'strength' },
    { id: 'c-plyo', slug: 'lower_body_plyometrics' },
    { id: 'c-mob', slug: 'mobility' },
];

describe('writeSport', () => {
    it('chip: sets the sport and resets everything downstream on a change', () => {
        const s = fresh({
            sport_id: 'old',
            pillarLevels: [{ categoryId: 'c', slug: 'sprints', level: 2 }],
            season_phase: 'in_season',
            sprintClubAnswered: true,
        });
        const p = writeSport(s, { sportId: 'soccer-id', slug: 'soccer', group: 'sprint_field', freeText: null });
        expect(p).toMatchObject({
            sport_id: 'soccer-id',
            sport_slug: 'soccer',
            athletic_group: 'sprint_field',
            sport_free_text: null,
            pillarLevels: [],
            categoryLevels: [],
            season_phase: null,
            sprintClubAnswered: false,
        });
    });

    it('same sport again keeps downstream answers', () => {
        const s = fresh({ sport_id: 'soccer-id', pillarLevels: [{ categoryId: 'c', slug: 'sprints', level: 2 }] });
        const p = writeSport(s, { sportId: 'soccer-id', slug: 'soccer', group: 'sprint_field', freeText: null });
        expect(p.pillarLevels).toBeUndefined();
    });

    it('free text matched only to a group → group fallback row, raw text kept', () => {
        const res = resolveSportMapping({ sport_slug: null, athletic_group: 'combat_striking' });
        expect(res).toEqual({ kind: 'sport', slug: 'group_combat_striking', group: 'combat_striking', matched: 'group' });
        if (res.kind !== 'sport') throw new Error('unreachable');
        const p = writeSport(fresh(), { sportId: 'gcs-id', slug: res.slug, group: res.group, freeText: '  Savate ' });
        expect(p).toMatchObject({
            sport_id: 'gcs-id',
            sport_slug: 'group_combat_striking',
            athletic_group: 'combat_striking',
            sport_free_text: 'Savate',
        });
    });

    it('„just more athletic“ → other / general', () => {
        const p = writeSport(fresh(), { sportId: 'other-id', slug: 'other', group: 'general', freeText: null });
        expect(p).toMatchObject({ sport_slug: 'other', athletic_group: 'general', sport_free_text: null });
    });

    it('unmatched text only stores the raw text', () => {
        expect(writeSportUnmatched(fresh(), { freeText: 'Quidditch' })).toEqual({ sport_free_text: 'Quidditch' });
    });
});

describe('writePhase', () => {
    it('season groups write season_phase and clear the date', () => {
        expect(writePhase(fresh(), { kind: 'season', phase: 'pre_season' }))
            .toEqual({ season_phase: 'pre_season', competition_date: null });
    });
    it('combat groups write competition_date and keep season_phase null', () => {
        expect(writePhase(fresh(), { kind: 'competition', date: '2027-02-06' }))
            .toEqual({ season_phase: null, competition_date: '2027-02-06' });
        expect(writePhase(fresh(), { kind: 'competition', date: null }))
            .toEqual({ season_phase: null, competition_date: null });
    });
});

// Saison-Sport in der Saison (Spieltage werden gefragt)
const SOCCER_IN_SEASON: Partial<OnboardingState> = { sport_slug: 'soccer', athletic_group: 'sprint_field', season_phase: 'in_season' };

describe('sport week: seasonal vs date-based', () => {
    it('game days are asked only for match sports in season', () => {
        expect(asksGameDays(fresh(SOCCER_IN_SEASON))).toBe(true);
        expect(asksGameDays(fresh({ ...SOCCER_IN_SEASON, season_phase: 'off_season' }))).toBe(false);
        expect(asksGameDays(fresh({ sport_slug: 'muay_thai', athletic_group: 'combat_striking' }))).toBe(false);
        // Individualsport in einer Saison-Gruppe (Sprint) ist datumsbasiert
        expect(asksGameDays(fresh({ sport_slug: 'sprinting', athletic_group: 'sprint_field', season_phase: 'in_season' }))).toBe(false);
        expect(asksGameDays(fresh({ sport_slug: 'other', athletic_group: 'general' }))).toBe(false);
    });

    it('seasonal in season: game days, then training days (never both on one day)', () => {
        let s = fresh(SOCCER_IN_SEASON);
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, writeSportDays(s, { days: [2, 4, 6] }));
        expect(s.weekly_schedule.sessions).toEqual([
            { day_of_week: 2, type: 'team_training', intensity: 6 },
            { day_of_week: 4, type: 'team_training', intensity: 6 },
            { day_of_week: 6, type: 'game', intensity: 6 },
        ]);
        // Zurück zu den Spieltagen: Do wird Spiel → kein Training mehr am Do
        s = apply(s, writeGameDays(s, { days: [4, 6] }));
        expect(s.weekly_schedule.sessions.map((x) => [x.day_of_week, x.type])).toEqual([
            [2, 'team_training'], [4, 'game'], [6, 'game'],
        ]);
        expect(trainingDaysOf(s)).toEqual([2]);
    });

    it('seasonal off-season: training only, no games', () => {
        let s = fresh({ ...SOCCER_IN_SEASON, season_phase: 'off_season' });
        s = apply(s, writeSportDays(s, { days: [1, 3] }));
        expect(s.weekly_schedule.sessions.map((x) => x.type)).toEqual(['team_training', 'team_training']);
    });

    it('combat with a fight date: all days are team_training (ruling F2), no game question', () => {
        let s = fresh({ sport_slug: 'muay_thai', athletic_group: 'combat_striking' });
        s = apply(s, writePhase(s, { kind: 'competition', date: '2027-02-06' }));
        s = apply(s, writeSportDays(s, { days: [1, 3, 5] }));
        expect(s.competition_date).toBe('2027-02-06');
        expect(s.weekly_schedule.sessions).toEqual([1, 3, 5].map((d) => ({ day_of_week: d, type: 'team_training', intensity: 6 })));
    });

    it('phase change away from in-season clears stored games (and their durations)', () => {
        let s = fresh({ ...SOCCER_IN_SEASON, preferred_workout_days: [1, 6] });
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, writeSportDays(s, { days: [2] }));
        s = apply(s, writeWeekPlan(s, { days: weekPlanDefaults(s) }));
        s = apply(s, writePhase(s, { kind: 'season', phase: 'off_season' }));
        expect(s.weekly_schedule.sessions).toEqual([{ day_of_week: 2, type: 'team_training', intensity: 6 }]);
        expect(s.preferred_day_durations).toEqual([{ day_of_week: 1, minutes: 60 }]);
        // Wieder in-season ohne Spiele → nichts zu löschen, nur die Phase
        expect(writePhase(s, { kind: 'season', phase: 'in_season' })).toEqual({ season_phase: 'in_season', competition_date: null });
    });

    it('training days drop games when the sport is no longer seasonal in season (e.g. changed to general)', () => {
        let s = fresh(SOCCER_IN_SEASON);
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, { sport_slug: 'other', athletic_group: 'general', season_phase: null });
        s = apply(s, writeSportDays(s, { days: [2] }));
        expect(s.weekly_schedule.sessions.map((x) => x.type)).toEqual(['team_training']);
    });

    it('no fixed days → empty schedule', () => {
        const s = fresh({ sport_slug: 'soccer', athletic_group: 'sprint_field' });
        expect(writeSportDays(s, { days: [] }).weekly_schedule).toEqual({ sessions: [], notes: null });
    });
});

describe('levels → categoryLevels', () => {
    it('anchors, „don’t know“ and unasked categories follow the experience', () => {
        let s = fresh();
        s = apply(s, writeExperience(s, { experience: 'beginner', categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'strength', answer: 3, categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'mobility', answer: 'unknown', categories: CATEGORIES }));
        expect(s.categoryLevels).toEqual([
            { categoryId: 'c-str', slug: 'strength', score: 75 },
            { categoryId: 'c-plyo', slug: 'lower_body_plyometrics', score: 25 },
            { categoryId: 'c-mob', slug: 'mobility', score: 25 },
        ]);
        // Erfahrung nachträglich geändert: Anker bleiben, Rest folgt
        s = apply(s, writeExperience(s, { experience: 'experienced', categories: CATEGORIES }));
        expect(s.categoryLevels.map((l) => l.score)).toEqual([75, 60, 60]);
    });

    it('re-answering a category replaces its score', () => {
        let s = fresh({ training_experience: 'intermediate' });
        s = apply(s, writeLevel(s, { slug: 'strength', answer: 0, categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'strength', answer: 4, categories: CATEGORIES }));
        expect(s.categoryLevels[0].score).toBe(90);
        expect(s.categoryLevels[1].score).toBe(45);
    });
});

describe('sport intensity', () => {
    it('keeps a training day’s intensity across changes; new days and type changes start at 6', () => {
        let s = fresh(SOCCER_IN_SEASON);
        s = apply(s, writeSportDays(s, { days: [2, 4] }));
        s = apply(s, writeSportIntensities(s, { intensities: { 2: 8, 4: 3 } }));
        s = apply(s, writeGameDays(s, { days: [4] }));
        s = apply(s, writeSportDays(s, { days: [2, 5] }));
        expect(s.weekly_schedule.sessions).toEqual([
            { day_of_week: 2, type: 'team_training', intensity: 8 },
            { day_of_week: 4, type: 'game', intensity: 6 },
            { day_of_week: 5, type: 'team_training', intensity: 6 },
        ]);
    });

    it('sets intensity only on training days (games have no slider, like the sport-day-editor) and clamps 1–10', () => {
        let s = fresh(SOCCER_IN_SEASON);
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, writeSportDays(s, { days: [2] }));
        expect(trainingDaysOf(s)).toEqual([2]);
        const p = writeSportIntensities(s, { intensities: { 2: 14, 6: 2 } });
        expect(p.weekly_schedule?.sessions).toEqual([
            { day_of_week: 2, type: 'team_training', intensity: 10 },
            { day_of_week: 6, type: 'game', intensity: 6 },
        ]);
        expect(writeSportIntensities(s, { intensities: { 2: 0 } }).weekly_schedule?.sessions[0].intensity).toBe(1);
    });
});

describe('week plan', () => {
    it('a day whose sport status changes loses its stored duration and is re-defaulted', () => {
        let s = fresh({ ...SOCCER_IN_SEASON, preferred_workout_days: [1, 2, 4, 6] });
        s = apply(s, writeSportDays(s, { days: [2, 6] }));
        s = apply(s, writeWeekPlan(s, { days: weekPlanDefaults(s) }));
        expect(s.preferred_day_durations).toEqual([
            { day_of_week: 1, minutes: 60 },
            { day_of_week: 2, minutes: 30 },
            { day_of_week: 4, minutes: 60 },
            { day_of_week: 6, minutes: 30 },
        ]);
        // Back: Do wird Sport-Tag, Di fällt weg, Sa wird Spiel → nur Mo behält seine Dauer
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, writeSportDays(s, { days: [4] }));
        expect(s.preferred_day_durations).toEqual([{ day_of_week: 1, minutes: 60 }]);
        expect(weekPlanDefaults(s).map((d) => d.minutes)).toEqual([60, 60, 30, 30]);
        // Unveränderter Status → Dauer bleibt
        s = apply(s, writeWeekPlan(s, { days: weekPlanDefaults(s).map((d) => ({ ...d, minutes: 45 as const })) }));
        s = apply(s, writeGameDays(s, { days: [6] }));
        expect(s.preferred_day_durations?.every((d) => d.minutes === 45)).toBe(true);
    });

    it('defaults: 30 min on days with a sport session, the global fallback (60) elsewhere, best-equipped place preselected', () => {
        const s = fresh({
            preferred_workout_days: [1, 2, 6],
            environmentIds: ['home', 'gym'],
            environmentSlugs: ['home', 'gym'],
            weekly_schedule: { sessions: [
                { day_of_week: 2, type: 'team_training', intensity: 6 },
                { day_of_week: 6, type: 'game', intensity: 6 },
            ], notes: null },
        });
        expect(weekPlanDefaults(s)).toEqual([
            { day: 1, minutes: 60, environmentId: 'gym' },
            { day: 2, minutes: 30, environmentId: 'gym' },
            { day: 6, minutes: 30, environmentId: 'gym' },
        ]);
    });

    it('defaults: stored answers win (back navigation)', () => {
        const s = fresh({
            preferred_workout_days: [2, 4],
            environmentIds: ['gym', 'home'],
            weekly_schedule: { sessions: [{ day_of_week: 2, type: 'team_training', intensity: 6 }], notes: null },
            preferred_day_durations: [{ day_of_week: 2, minutes: 60 }],
            dayEnvironments: [{ day_of_week: 4, environment_id: 'home' }],
        });
        expect(weekPlanDefaults(s)).toEqual([
            { day: 2, minutes: 60, environmentId: 'gym' },
            { day: 4, minutes: 60, environmentId: 'home' },
        ]);
    });

    it('writes per-day durations, places only with several places, global fallback 60min like workout-prefs-step', () => {
        const s = fresh({ preferred_workout_days: [1, 3, 5], environmentIds: ['gym', 'home'] });
        expect(writeWeekPlan(s, { days: [
            { day: 5, minutes: 90, environmentId: 'home' },
            { day: 1, minutes: 45, environmentId: 'gym' },
            { day: 3, minutes: 30, environmentId: null },
            { day: 7, minutes: 60, environmentId: 'gym' },
        ] })).toEqual({
            preferred_session_duration: '60min',
            preferred_day_durations: [
                { day_of_week: 1, minutes: 45 },
                { day_of_week: 3, minutes: 30 },
                { day_of_week: 5, minutes: 90 },
            ],
            dayEnvironments: [
                { day_of_week: 1, environment_id: 'gym' },
                { day_of_week: 5, environment_id: 'home' },
            ],
        });
        const single = fresh({ preferred_workout_days: [1], environmentIds: ['gym'], preferred_session_duration: '45min' });
        expect(writeWeekPlan(single, { days: [{ day: 1, minutes: 60, environmentId: 'gym' }] })).toEqual({
            preferred_session_duration: '45min',
            preferred_day_durations: [{ day_of_week: 1, minutes: 60 }],
            dayEnvironments: [],
        });
    });
});

describe('equipment per place', () => {
    const GYM = ['barbell', 'dumbbell', 'rack'];
    const HOME = ['dumbbell', 'band'];

    it('one place: selection → equipmentIds, rest → deselected, no mapping (like classic)', () => {
        const s = fresh({ environmentIds: ['gym'] });
        expect(envEquipmentPrefill(s, 'gym', GYM)).toEqual(GYM);
        const p = writeEnvEquipment(s, { environmentId: 'gym', available: GYM, selected: ['barbell', 'dumbbell'] });
        expect(p).toEqual({ equipmentIds: ['barbell', 'dumbbell'], deselectedEquipmentIds: ['rack'], equipmentEnvironments: [] });
        // Zurück: Vorauswahl wie der klassische Step (alles minus Abwahl)
        expect(envEquipmentPrefill(apply(s, p), 'gym', GYM)).toEqual(['barbell', 'dumbbell']);
    });

    it('Stufen (18.12.): ohne Wahl nur Standard-Geräte vorausgewählt, gewählte Extras bleiben', () => {
        const s = fresh({ environmentIds: ['gym'] });
        const standard = new Set(['barbell', 'dumbbell']);
        expect(envEquipmentPrefill(s, 'gym', [...GYM, 'sled'], standard)).toEqual(['barbell', 'dumbbell']);
        const p = writeEnvEquipment(s, { environmentId: 'gym', available: [...GYM, 'sled'], selected: ['barbell', 'dumbbell', 'sled'] });
        expect(envEquipmentPrefill(apply(s, p), 'gym', [...GYM, 'sled'], standard)).toEqual(['barbell', 'dumbbell', 'sled']);
    });

    it('several places: explicit mapping per place, union, deselected = owned nowhere', () => {
        let s = fresh({ environmentIds: ['gym', 'home'] });
        s = apply(s, writeEnvEquipment(s, { environmentId: 'gym', available: GYM, selected: GYM }));
        // Zuhause nur das Band — die Kurzhantel gibt es nur im Gym
        s = apply(s, writeEnvEquipment(s, { environmentId: 'home', available: HOME, selected: ['band'] }));
        expect(s.equipmentIds.sort()).toEqual(['band', 'barbell', 'dumbbell', 'rack']);
        expect(s.deselectedEquipmentIds).toEqual([]);
        expect(s.equipmentEnvironments).toEqual([
            { equipment_id: 'barbell', environment_id: 'gym' },
            { equipment_id: 'dumbbell', environment_id: 'gym' },
            { equipment_id: 'rack', environment_id: 'gym' },
            { equipment_id: 'band', environment_id: 'home' },
        ]);
        expect(envEquipmentPrefill(s, 'home', HOME)).toEqual(['band']);

        // Gym erneut: ohne Rack → Rack nirgends mehr vorhanden
        s = apply(s, writeEnvEquipment(s, { environmentId: 'gym', available: GYM, selected: ['barbell', 'dumbbell'] }));
        expect(s.equipmentIds.sort()).toEqual(['band', 'barbell', 'dumbbell']);
        expect(s.deselectedEquipmentIds).toEqual(['rack']);
    });

    it('changing places drops day and equipment assignments of removed places', () => {
        const s = fresh({
            environmentIds: ['gym', 'home'],
            dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }, { day_of_week: 3, environment_id: 'home' }],
            equipmentEnvironments: [
                { equipment_id: 'barbell', environment_id: 'gym' },
                { equipment_id: 'band', environment_id: 'home' },
            ],
        });
        expect(writeEnvironments(s, { environments: [{ id: 'gym', slug: 'gym' }, { id: 'outdoor', slug: 'outdoor' }] }))
            .toEqual({
                environmentIds: ['gym', 'outdoor'],
                environmentSlugs: ['gym', 'outdoor'],
                dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }],
                equipmentEnvironments: [{ equipment_id: 'barbell', environment_id: 'gym' }],
            });
        const single = writeEnvironments(s, { environments: [{ id: 'gym', slug: 'gym' }] });
        expect(single.dayEnvironments).toEqual([]);
        expect(single.equipmentEnvironments).toEqual([]);
    });

    it('removing a workout day drops its place and duration', () => {
        const s = fresh({
            preferred_workout_days: [1, 3],
            dayEnvironments: [{ day_of_week: 1, environment_id: 'gym' }, { day_of_week: 3, environment_id: 'home' }],
            preferred_day_durations: [{ day_of_week: 1, minutes: 45 }, { day_of_week: 3, minutes: 30 }],
        });
        const p = writeWorkoutDays(s, { days: [1, 5] });
        expect(p.dayEnvironments).toEqual([{ day_of_week: 1, environment_id: 'gym' }]);
        expect(p.preferred_day_durations).toEqual([{ day_of_week: 1, minutes: 45 }]);
    });
});

describe('writePillarsEdit', () => {
    const levels = [
        { categoryId: 'c-str', slug: 'strength', level: 3 as const },
        { categoryId: 'c-plyo', slug: 'lower_body_plyometrics', level: 3 as const },
        { categoryId: 'c-sprint', slug: 'sprints', level: 1 as const },
    ];

    it('keeps levels inside the budget unchanged (3 + 3 + 1 = budget 7)', () => {
        expect(writePillarsEdit(fresh(), { levels, budget: pillarBudget(3) })).toEqual({ pillarLevels: levels });
    });

    it('normalizes over-budget levels like pillar-stepper-step', () => {
        const p = writePillarsEdit(fresh(), { levels, budget: 6 });
        expect(budgetSpent(p.pillarLevels!)).toBeLessThanOrEqual(6);
        p.pillarLevels!.forEach((l) => expect(l.level).toBeGreaterThanOrEqual(1));
    });

    it('summary bubble shows dots per level', () => {
        const label = (slug: string) => ({ strength: 'Kraft', lower_body_plyometrics: 'Sprungkraft', sprints: 'Sprint' })[slug]!;
        expect(pillarSummary(levels, label)).toBe('Kraft ●●● · Sprungkraft ●●● · Sprint ●○○');
    });
});

describe('writeBirthDate', () => {
    const now = new Date(2026, 11, 14);

    it('writes ISO for a valid date', () => {
        expect(writeBirthDate(fresh(), { day: 5, month: 3, year: 2000 }, now)).toEqual({ birth_date: '2000-03-05' });
    });

    it('rejects impossible dates and under-13s (no patch)', () => {
        expect(writeBirthDate(fresh(), { day: 31, month: 2, year: 2000 }, now)).toEqual({});
        expect(writeBirthDate(fresh(), { day: 15, month: 12, year: 2013 }, now)).toEqual({});
        // genau 13 am Stichtag ist erlaubt
        expect(writeBirthDate(fresh(), { day: 14, month: 12, year: 2013 }, now)).toEqual({ birth_date: '2013-12-14' });
    });

    it('bubble date is localized with the full month name', () => {
        expect(formatBirthDate({ day: 15, month: 6, year: 2000 }, 'de')).toBe('15. Juni 2000');
        expect(formatBirthDate({ day: 15, month: 6, year: 2000 }, 'en')).toBe('June 15, 2000');
    });
});

describe('writeHeight / writeWeight', () => {
    it('metric is stored as is, with unit_system', () => {
        expect(writeHeight(fresh(), { system: 'metric', cm: 178 })).toEqual({ height_in_cm: 178, unit_system: 'metric' });
        expect(writeWeight(fresh(), { system: 'metric', kg: 82 })).toEqual({ weight_in_kg: 82, unit_system: 'metric' });
    });

    it('imperial is converted to metric for storage', () => {
        // 5 ft 10 in = 70 in = 177.8 cm
        expect(writeHeight(fresh(), { system: 'imperial', ft: 5, inch: 10 })).toEqual({ height_in_cm: 178, unit_system: 'imperial' });
        // 180 lb / 2.2046 = 81.6 kg
        expect(writeWeight(fresh(), { system: 'imperial', lb: 180 })).toEqual({ weight_in_kg: 82, unit_system: 'imperial' });
    });

    it('imperial with untouched ft/in wheels keeps the original cm (no lossy round trip)', () => {
        // 177 cm → 5 ft 10 in → 178 cm wäre ein Sprung; cm bleibt, System wird trotzdem imperial
        expect(writeHeight(fresh(), { system: 'imperial', cm: 177 })).toEqual({ height_in_cm: 177, unit_system: 'imperial' });
    });
});
