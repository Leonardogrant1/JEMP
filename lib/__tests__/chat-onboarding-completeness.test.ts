import {
    envEquipmentPrefill, weekPlanDefaults, writeAttribution, writeBirthDate, writeEnvEquipment,
    writeEnvironments, writeExperience, writeGender, writeHeight, writeInjuries, writeLevel, writeName, writePhase,
    writeGameDays, writePillars, writePillarsEdit, writeSport, writeSportDays, writeSportIntensities, writeWeekPlan,
    writeWeight, writeWorkoutDays,
} from '@/lib/chat-onboarding/writes';
import { initialLevels, pillarBudget, type PillarPreset } from '@/lib/pillar-budget';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

// Fixtures statt Supabase
const CATEGORIES = ['strength', 'lower_body_plyometrics', 'upper_body_plyometrics', 'mobility', 'sprints', 'cod', 'conditioning']
    .map((slug) => ({ id: `cat-${slug}`, slug }));
const GYM = { id: 'env-gym', slug: 'gym' };
const HOME = { id: 'env-home', slug: 'home' };
// Geräte je Ort (environment_equipments)
const GYM_EQUIPMENT = ['eq-barbell', 'eq-dumbbell', 'eq-rack'];
const HOME_EQUIPMENT = ['eq-dumbbell', 'eq-band'];
const PRESETS: PillarPreset[] = CATEGORIES.map((c) => ({ categoryId: c.id, slug: c.slug, level: 2 }));

const apply = (s: OnboardingState, p: Partial<OnboardingState>): OnboardingState => ({ ...s, ...p });

function freshState(): OnboardingState {
    useOnboardingStore.getState().reset();
    return { ...useOnboardingStore.getState() };
}

function expectComplete(s: OnboardingState) {
    expect(s.first_name).toBeTruthy();
    expect(s.sport_id).toBeTruthy();
    expect(s.athletic_group).toBeTruthy();
    expect(s.weekly_schedule.sessions.length).toBeGreaterThan(0);
    s.weekly_schedule.sessions.forEach((x) => {
        expect(x.intensity).toBeGreaterThanOrEqual(1);
        expect(x.intensity).toBeLessThanOrEqual(10);
    });
    expect(s.categoryLevels.map((l) => l.categoryId).sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
    expect(s.pillarLevels.length).toBeGreaterThan(0);
    expect(s.environmentIds.length).toBeGreaterThanOrEqual(1);
    expect(s.equipmentIds.length).toBeGreaterThan(0);
    expect(s.preferred_workout_days?.length).toBeGreaterThanOrEqual(2);
    expect(s.preferred_session_duration).toBeTruthy();
    // Wochenplan: Dauer für jeden Athletik-Tag
    expect(s.preferred_day_durations?.map((d) => d.day_of_week)).toEqual(s.preferred_workout_days);
    expect(s.gender).toBeTruthy();
    // Kapitel 4 · Dein Körper — seit Iteration 1 im Chat statt als Screens
    expect(s.birth_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s.height_in_cm).toBeGreaterThan(0);
    expect(s.weight_in_kg).toBeGreaterThan(0);
}

describe('chat onboarding: data completeness', () => {
    it('persona (a): soccer, in season, game Saturday, intensities, 3 workout days (one on a practice day), gym, no injuries', () => {
        let s = freshState();
        s = apply(s, writeName(s, { firstName: 'Max' }));
        s = apply(s, writeSport(s, { sportId: 'sport-soccer', slug: 'soccer', group: 'sprint_field', freeText: null }));
        s = apply(s, writePhase(s, { kind: 'season', phase: 'in_season' }));
        // Saison-Sport in der Saison: erst Spieltage, dann Training
        s = apply(s, writeGameDays(s, { days: [6] }));
        s = apply(s, writeSportDays(s, { days: [2, 4] }));
        // Intensität je Trainingstag (Spiel ohne Regler, bleibt 6)
        s = apply(s, writeSportIntensities(s, { intensities: { 2: 7, 4: 4 } }));
        s = apply(s, writeExperience(s, { experience: 'intermediate', categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'strength', answer: 2, categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'sprints', answer: 'unknown', categories: CATEGORIES }));
        s = apply(s, writePillars(s, { levels: initialLevels(PRESETS, null) }));
        s = apply(s, writeEnvironments(s, { environments: [GYM] }));
        // Gym „Passt“ = alle Gym-Geräte
        s = apply(s, writeEnvEquipment(s, { environmentId: GYM.id, available: GYM_EQUIPMENT, selected: GYM_EQUIPMENT }));
        s = apply(s, writeWorkoutDays(s, { days: [1, 3, 4] }));
        // Wochenplan mit Defaults: Do hat Vereinstraining → 30 Min.
        s = apply(s, writeWeekPlan(s, { days: weekPlanDefaults(s) }));
        s = apply(s, writeInjuries(s, { text: null }));
        s = apply(s, writeGender(s, { gender: 'male' }));
        s = apply(s, writeAttribution(s, { source: 'tiktok' }));
        s = apply(s, writeBirthDate(s, { day: 15, month: 6, year: 2000 }));
        s = apply(s, writeHeight(s, { system: 'metric', cm: 178 }));
        s = apply(s, writeWeight(s, { system: 'metric', kg: 82 }));

        expectComplete(s);
        expect(s.birth_date).toBe('2000-06-15');
        expect(s.height_in_cm).toBe(178);
        expect(s.weight_in_kg).toBe(82);
        expect(s.unit_system).toBe('metric');
        expect(s.season_phase).toBe('in_season');
        expect(s.weekly_schedule.sessions).toEqual([
            { day_of_week: 2, type: 'team_training', intensity: 7 },
            { day_of_week: 4, type: 'team_training', intensity: 4 },
            { day_of_week: 6, type: 'game', intensity: 6 },
        ]);
        expect(s.preferred_workout_days).toEqual([1, 3, 4]);
        expect(s.preferred_session_duration).toBe('60min');
        expect(s.preferred_day_durations).toEqual([
            { day_of_week: 1, minutes: 60 },
            { day_of_week: 3, minutes: 60 },
            { day_of_week: 4, minutes: 30 },
        ]);
        expect(s.equipmentIds).toEqual(GYM_EQUIPMENT);
        expect(s.deselectedEquipmentIds).toEqual([]);
        expect(s.categoryLevels.find((l) => l.slug === 'strength')?.score).toBe(55);
        expect(s.categoryLevels.find((l) => l.slug === 'sprints')?.score).toBe(45);
        expect(s.schedule_notes).toBeNull();
        // genau ein Ort: keine Geräte-/Tages-Zuordnung nötig
        expect(s.equipmentEnvironments).toEqual([]);
        expect(s.dayEnvironments).toEqual([]);
    });

    it('persona (b): free text Muay Thai, fight in 8 weeks (no games), gym + home with own equipment, per-day plan, injury text', () => {
        let s = freshState();
        const date = new Date(Date.now() + 56 * 86400000).toISOString().slice(0, 10);
        s = apply(s, writeName(s, { firstName: 'Lena' }));
        // gemocktes Ergebnis des Sport-Mappings
        s = apply(s, writeSport(s, { sportId: 'sport-muay-thai', slug: 'muay_thai', group: 'combat_striking', freeText: 'Muay Thai' }));
        s = apply(s, writePhase(s, { kind: 'competition', date }));
        // Kampfsport: Kampf-Datum statt Spieltagen, alle Tage sind Training
        s = apply(s, writeSportDays(s, { days: [2, 4] }));
        s = apply(s, writeSportIntensities(s, { intensities: { 2: 9, 4: 5 } }));
        s = apply(s, writeExperience(s, { experience: 'experienced', categories: CATEGORIES }));
        s = apply(s, writeLevel(s, { slug: 'mobility', answer: 3, categories: CATEGORIES }));
        s = apply(s, writePillars(s, { levels: initialLevels(PRESETS, null) }));
        // „Selbst anpassen“: Stepper im Dock
        s = apply(s, writePillarsEdit(s, {
            levels: s.pillarLevels.map((l) => (l.slug === 'mobility' ? { ...l, level: 3 as const } : { ...l, level: 1 as const })),
            budget: pillarBudget(PRESETS.length),
        }));
        s = apply(s, writeEnvironments(s, { environments: [GYM, HOME] }));
        // Gym „Anpassen“: ohne Rack; Zuhause vorausgewählt, Kurzhantel abgewählt
        s = apply(s, writeEnvEquipment(s, { environmentId: GYM.id, available: GYM_EQUIPMENT, selected: ['eq-barbell', 'eq-dumbbell'] }));
        expect(envEquipmentPrefill(s, HOME.id, HOME_EQUIPMENT)).toEqual(HOME_EQUIPMENT);
        s = apply(s, writeEnvEquipment(s, { environmentId: HOME.id, available: HOME_EQUIPMENT, selected: ['eq-band'] }));
        s = apply(s, writeWorkoutDays(s, { days: [1, 2, 5] }));
        s = apply(s, writeWeekPlan(s, { days: [
            { day: 1, minutes: 45, environmentId: GYM.id },
            { day: 2, minutes: 30, environmentId: null },
            { day: 5, minutes: 90, environmentId: HOME.id },
        ] }));
        s = apply(s, writeInjuries(s, { text: 'Linke Schulter tut bei Überkopf weh' }));
        s = apply(s, writeGender(s, { gender: 'female' }));
        s = apply(s, writeBirthDate(s, { day: 2, month: 11, year: 1998 }));
        s = apply(s, writeHeight(s, { system: 'imperial', ft: 5, inch: 6 }));
        s = apply(s, writeWeight(s, { system: 'imperial', lb: 135 }));

        expectComplete(s);
        expect(s.pillarLevels.find((l) => l.slug === 'mobility')?.level).toBe(3);
        expect(s.birth_date).toBe('1998-11-02');
        expect(s.height_in_cm).toBe(168);
        expect(s.weight_in_kg).toBe(61);
        expect(s.unit_system).toBe('imperial');
        expect(s.competition_date).toBe(date);
        expect(s.season_phase).toBeNull();
        expect(s.sport_free_text).toBe('Muay Thai');
        // Kampfsport ist datumsbasiert: nur team_training, kein Spieltag
        expect(s.weekly_schedule.sessions).toEqual([
            { day_of_week: 2, type: 'team_training', intensity: 9 },
            { day_of_week: 4, type: 'team_training', intensity: 5 },
        ]);
        expect(s.schedule_notes).toBe('Linke Schulter tut bei Überkopf weh');
        expect(s.equipmentIds.sort()).toEqual(['eq-band', 'eq-barbell', 'eq-dumbbell']);
        expect(s.deselectedEquipmentIds).toEqual(['eq-rack']);
        expect(s.equipmentEnvironments).toEqual([
            { equipment_id: 'eq-barbell', environment_id: GYM.id },
            { equipment_id: 'eq-dumbbell', environment_id: GYM.id },
            { equipment_id: 'eq-band', environment_id: HOME.id },
        ]);
        expect(s.preferred_session_duration).toBe('60min');
        expect(s.dayEnvironments).toEqual([
            { day_of_week: 1, environment_id: GYM.id },
            { day_of_week: 5, environment_id: HOME.id },
        ]);
        expect(s.preferred_day_durations).toEqual([
            { day_of_week: 1, minutes: 45 },
            { day_of_week: 2, minutes: 30 },
            { day_of_week: 5, minutes: 90 },
        ]);
    });
});
