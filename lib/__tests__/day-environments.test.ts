import { dayEnvironmentsForProfile, envRefs, fillDayEnvironments, preferredEnvironmentId } from '@/lib/day-environments';

const gym = { id: 'env_gym', slug: 'gym' };
const home = { id: 'env_home', slug: 'home' };
const outdoor = { id: 'env_outdoor', slug: 'outdoor' };

describe('preferredEnvironmentId (Vorauswahl je Trainingstag, 18.12.)', () => {
    it('Gym vor Home vor Outdoor — unabhängig von der Reihenfolge der Auswahl', () => {
        expect(preferredEnvironmentId([outdoor, home, gym])).toBe('env_gym');
        expect(preferredEnvironmentId([outdoor, home])).toBe('env_home');
        expect(preferredEnvironmentId([outdoor])).toBe('env_outdoor');
    });
    it('unbekannter Ort: der erste; kein Ort: null', () => {
        expect(preferredEnvironmentId([{ id: 'x', slug: 'pool' }])).toBe('x');
        expect(preferredEnvironmentId([])).toBeNull();
    });
});

describe('fillDayEnvironments', () => {
    it('jeder Trainingstag bekommt einen Ort, gewählte bleiben', () => {
        expect(fillDayEnvironments([1, 3, 5], { 3: 'env_home' }, [home, gym])).toEqual({ 1: 'env_gym', 3: 'env_home', 5: 'env_gym' });
    });
    it('Wahl eines nicht mehr gewählten Orts fällt auf die Vorauswahl zurück', () => {
        expect(fillDayEnvironments([1], { 1: 'env_outdoor' }, [home, gym])).toEqual({ 1: 'env_gym' });
    });
    it('Tage, die keine Trainingstage mehr sind, fallen weg', () => {
        expect(fillDayEnvironments([1], { 1: 'env_home', 4: 'env_home' }, [home, gym])).toEqual({ 1: 'env_home' });
    });
    it('ein Ort: keine Tages-Zuordnung (wie bisher)', () => {
        expect(fillDayEnvironments([1, 3], { 1: 'env_gym' }, [gym])).toEqual({});
    });
});

describe('dayEnvironmentsForProfile', () => {
    it('Listenformat, sortiert; leer → null', () => {
        const envs = envRefs(['env_home', 'env_gym'], ['home', 'gym']);
        expect(dayEnvironmentsForProfile([5, 2], [{ day_of_week: 5, environment_id: 'env_home' }], envs)).toEqual([
            { day_of_week: 2, environment_id: 'env_gym' },
            { day_of_week: 5, environment_id: 'env_home' },
        ]);
        expect(dayEnvironmentsForProfile([2], [], [gym])).toBeNull();
    });
});
