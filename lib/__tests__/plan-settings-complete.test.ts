import { hasCompletePlanSettings } from '@/lib/plan-settings-complete';

const mockTables: Record<string, unknown> = {};
jest.mock('@/services/supabase/client', () => ({
    supabase: {
        from: (table: string) => ({ select: () => ({ eq: () => Promise.resolve(mockTables[table]) }) }),
    },
}));

const game = (day_of_week: number) => ({ day_of_week, type: 'game', intensity: 6 });
const training = (day_of_week: number) => ({ day_of_week, type: 'team_training', intensity: 6 });
const profile = (days: number[] | null, sessions: unknown[]) => ({
    id: 'u', preferred_workout_days: days, preferred_session_duration: '60min',
    weekly_schedule: { sessions, notes: null }, sprints_covered_by_club: false,
}) as never;

describe('hasCompletePlanSettings', () => {
    beforeEach(() => {
        mockTables.user_environments = { count: 1 };
        mockTables.user_pillar_levels = { data: [{ level: 2, set_by_wizard: true, categories: { id: 'c', slug: 'strength' } }] };
    });
    const teen = [training(1), training(2), training(3), training(5), game(6), game(7)];

    it('gültige Tage → vollständig, bei hoher Belastung reicht einer', async () => {
        expect(await hasCompletePlanSettings(profile([1, 4], teen))).toBe(true);
        expect(await hasCompletePlanSettings(profile([1], teen))).toBe(true);
    });
    it('gespeicherter Spieltag, zu wenige oder keine Tage → neu fragen', async () => {
        expect(await hasCompletePlanSettings(profile([1, 6], teen))).toBe(false);
        expect(await hasCompletePlanSettings(profile([1], []))).toBe(false);
        expect(await hasCompletePlanSettings(profile(null, teen))).toBe(false);
    });
    it('kein freier Tag → nicht vollständig', async () => {
        expect(await hasCompletePlanSettings(profile([1, 3], [1, 2, 3, 4, 5, 6, 7].map(game)))).toBe(false);
    });
    it('zählt nur vom Wizard gesetzte Säulen, wie der Worker', async () => {
        const row = (slug: string, level: number, set_by_wizard: boolean) => ({ level, set_by_wizard, categories: { id: slug, slug } });
        const week = [training(1), training(2), training(3), training(5), game(7)];
        mockTables.user_pillar_levels = { data: [row('strength', 2, true), row('sprints', 2, true)] };
        expect(await hasCompletePlanSettings(profile([1, 3, 5], week))).toBe(true);
        mockTables.user_pillar_levels = { data: [row('strength', 2, true), row('sprints', 2, false)] };
        expect(await hasCompletePlanSettings(profile([1, 3, 5], week))).toBe(false);
    });
    it('Säulen nicht vom Wizard gesetzt oder Ladefehler → nicht vollständig', async () => {
        mockTables.user_pillar_levels = { data: [{ level: 2, set_by_wizard: false, categories: { id: 'c', slug: 'strength' } }] };
        expect(await hasCompletePlanSettings(profile([1, 4], teen))).toBe(false);
        mockTables.user_pillar_levels = { data: null, error: { message: 'x' } };
        expect(await hasCompletePlanSettings(profile([1, 4], teen))).toBe(false);
    });
});
