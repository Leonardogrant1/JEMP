import { buildPlanChatState, type PlanChatRows } from '@/lib/plan-chat/hydrate';
import { envEquipmentPrefill } from '@/lib/chat-onboarding/writes';
import { buildProfileUpdate } from '@/lib/plan-chat/save';
import { useOnboardingStore, type OnboardingState } from '@/stores/onboarding-store';
import type { WeeklyScheduleSession } from '@/types/user-data';
import type { UserProfile } from '@/providers/current-user-provider';

// jest hebt jest.mock über die Imports
jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

const emptyRows: PlanChatRows = {
    environments: [], userEnvironmentIds: [], userEquipmentIds: [], equipmentEnvironments: [], pillarLevels: [], athleticGroup: null, availableEquipmentIds: [],
};

function state(patch: Partial<OnboardingState> = {}): OnboardingState {
    useOnboardingStore.getState().reset();
    return { ...useOnboardingStore.getState(), ...patch };
}
const A = { previousNotes: null as string | null, injuriesConfirmed: true };

describe('buildPlanChatState', () => {
    it('leeres Profil ohne Rows wirft nicht und liefert Defaults', () => {
        const profile = { id: 'u1', weekly_schedule: null, sport: null } as unknown as UserProfile;
        const s = buildPlanChatState(profile, emptyRows);
        expect(s.weekly_schedule).toEqual({ sessions: [], notes: null });
        expect(s.environmentIds).toEqual([]);
        expect(s.pillarLevels).toEqual([]);
        expect(s.deselectedEquipmentIds).toEqual([]);
        expect(s.sprintClubAnswered).toBe(false);
    });

    it('volles Profil wird 1:1 übernommen', () => {
        const sessions = [{ day_of_week: 2, type: 'team_training', intensity: 6 }];
        const profile = {
            id: 'u1', first_name: 'Leo', sport_id: 'sp1', sport: { id: 'sp1', slug: 'soccer', athletic_group: 'sprint_field' },
            season_phase: 'in_season', competition_date: null,
            weekly_schedule: { sessions, notes: null },
            preferred_workout_days: [1, 3, 5], preferred_session_duration: '60min',
            preferred_day_durations: [{ day_of_week: 1, minutes: 45 }],
            schedule_notes: 'Knie', height_in_cm: 180, weight_in_kg: 75, unit_system: 'metric',
            sprints_covered_by_club: true, sprint_distance: '20_40m',
            day_environments: [{ day_of_week: 1, environment_id: 'e1' }],
        } as unknown as UserProfile;
        const rows: PlanChatRows = {
            environments: [{ id: 'e1', slug: 'gym' }, { id: 'e2', slug: 'home' }, { id: 'e3', slug: 'outdoor' }],
            userEnvironmentIds: ['e1', 'e2'],
            userEquipmentIds: ['q1', 'q2'],
            equipmentEnvironments: [{ equipment_id: 'q1', environment_id: 'e1' }],
            athleticGroup: null, availableEquipmentIds: ['q1', 'q2', 'q3'],
            pillarLevels: [
                { categoryId: 'c1', slug: 'strength', level: 2 },
                { categoryId: 'c2', slug: 'sprints', level: 1 },
                { categoryId: 'c3', slug: 'mobility', level: 3 },
            ],
        };
        const s = buildPlanChatState(profile, rows);
        expect(s).toMatchObject({
            first_name: 'Leo', sport_id: 'sp1', sport_slug: 'soccer', athletic_group: 'sprint_field',
            season_phase: 'in_season', competition_date: null,
            environmentIds: ['e1', 'e2'], environmentSlugs: ['gym', 'home'],
            equipmentIds: ['q1', 'q2'], deselectedEquipmentIds: ['q3'],
            equipmentEnvironments: rows.equipmentEnvironments,
            dayEnvironments: [{ day_of_week: 1, environment_id: 'e1' }],
            pillarLevels: rows.pillarLevels,
            sprintClubAnswered: true, sprints_covered_by_club: true, sprint_distance: '20_40m',
            preferred_workout_days: [1, 3, 5], preferred_session_duration: '60min',
            preferred_day_durations: [{ day_of_week: 1, minutes: 45 }],
            schedule_notes: 'Knie', height_in_cm: 180, weight_in_kg: 75, unit_system: 'metric',
        });
        expect(s.weekly_schedule).toEqual({ sessions, notes: null });
    });
});

describe('athletic_group aus rows', () => {
    it('nimmt rows.athleticGroup, wenn sport sie nicht trägt', () => {
        const profile = { id: 'u1', weekly_schedule: null, sport: { id: 's', slug: 'boxing' } } as unknown as UserProfile;
        expect(buildPlanChatState(profile, { ...emptyRows, athleticGroup: 'combat_striking' }).athletic_group).toBe('combat_striking');
    });
});

describe('Equipment-Prefill', () => {
    it('Gym-Nutzer mit nur Kurzhanteln bekommt genau diese vorbelegt', () => {
        const profile = { id: 'u1', weekly_schedule: null, sport: null } as unknown as UserProfile;
        const gymAvailable = ['barbell', 'dumbbell', 'cable'];
        const patch = buildPlanChatState(profile, {
            ...emptyRows,
            environments: [{ id: 'gym', slug: 'gym' }],
            userEnvironmentIds: ['gym'],
            userEquipmentIds: ['dumbbell'],
            availableEquipmentIds: [...gymAvailable, 'dumbbell'],
        });
        expect(patch.deselectedEquipmentIds).toEqual(['barbell', 'cable']);
        expect(envEquipmentPrefill(state(patch), 'gym', gymAvailable)).toEqual(['dumbbell']);
    });
});

describe('buildProfileUpdate', () => {
    it('Notizen geändert + bestätigt: kein Status', () => {
        const u = buildProfileUpdate(state({ schedule_notes: 'Knie, Schulter' }), { previousNotes: 'Knie', injuriesConfirmed: true });
        expect(u.schedule_notes).toBe('Knie, Schulter');
        expect(u).not.toHaveProperty('injury_extraction_status');
    });
    it('Notizen geändert + unbestätigt: pending', () => {
        const u = buildProfileUpdate(state({ schedule_notes: 'Knie, Schulter' }), { previousNotes: 'Knie', injuriesConfirmed: false });
        expect(u.injury_extraction_status).toBe('pending');
    });
    it('null vs. Leerzeichen: keine Änderung', () => {
        const u = buildProfileUpdate(state({ schedule_notes: '  ' }), { previousNotes: null, injuriesConfirmed: false });
        expect(u).not.toHaveProperty('injury_extraction_status');
        expect(u.schedule_notes).toBeNull();
    });
    it('leere Tag-Orte werden als null geschrieben', () => {
        expect(buildProfileUpdate(state({ dayEnvironments: [] }), A).day_environments).toBeNull();
    });
    it('setzt Phase, Datum, Woche, Last und Dauer-Fallback', () => {
        const sessions: WeeklyScheduleSession[] = [
            { day_of_week: 1, type: 'team_training' as const, intensity: 8 },
            { day_of_week: 3, type: 'team_training' as const, intensity: 8 },
            { day_of_week: 5, type: 'game' as const, intensity: 9 },
        ];
        const u = buildProfileUpdate(state({
            season_phase: 'pre_season', competition_date: '2027-03-01',
            weekly_schedule: { sessions, notes: null }, preferred_session_duration: null,
            dayEnvironments: [{ day_of_week: 1, environment_id: 'e1' }], height_in_cm: 0, weight_in_kg: 80,
            environmentIds: ['e1', 'e2'], environmentSlugs: ['home', 'gym'],
            preferred_workout_days: [3, 1],
        }), A);
        expect(u.season_phase).toBe('pre_season');
        expect(u.competition_date).toBe('2027-03-01');
        expect(u.weekly_schedule).toEqual({ sessions, notes: null });
        expect(u.preferred_session_duration).toBe('60min');
        expect(u.preferred_workout_days).toEqual([1, 3]);
        // Mo gewählt (Home), Mi ohne Wahl → vorausgewählt der am besten ausgestattete Ort (Gym, 18.12.)
        expect(u.day_environments).toEqual([{ day_of_week: 1, environment_id: 'e1' }, { day_of_week: 3, environment_id: 'e2' }]);
        expect(u).not.toHaveProperty('height_in_cm');
        expect(u.weight_in_kg).toBe(80);
        expect(typeof u.load_score).toBe('number');
        expect(typeof u.load_profile).toBe('string');
    });
});
