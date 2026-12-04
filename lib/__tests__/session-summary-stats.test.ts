import { summaryStats } from '@/lib/session-summary-stats';

const set = (set_number: number, o: Partial<{ side: string; performed_reps: number | null; performed_load_value: number | null }> = {}) => ({
    set_number, side: 'bilateral', performed_reps: 5, performed_load_value: 100, ...o,
});
const ex = (target_sets: number | null, performed_sets: ReturnType<typeof set>[]) => ({ target_sets, performed_sets });

describe('summaryStats', () => {
    it('zählt Sätze, Übungen, Wiederholungen und Volumen', () => {
        const stats = summaryStats([{ exercises: [ex(3, [set(1), set(2), set(3)]), ex(2, [set(1, { performed_load_value: null })])] }]);
        expect(stats).toMatchObject({ sets: 4, plannedSets: 5, exercises: 2, reps: 20, volumeKg: 1500 });
        expect(stats.completion).toBeCloseTo(0.8);
    });
    it('einseitig: links und rechts sind EIN Satz, Wiederholungen und Volumen zählen beide Seiten', () => {
        const stats = summaryStats([{ exercises: [ex(2, [set(1, { side: 'left' }), set(1, { side: 'right' }), set(2, { side: 'left' })])] }]);
        expect(stats).toMatchObject({ sets: 2, reps: 15, volumeKg: 1500 });
    });
    it('Übungen ohne geloggten Satz zählen nicht als gemacht, aber als geplant', () => {
        const stats = summaryStats([{ exercises: [ex(3, []), ex(3, [set(1), set(2), set(3)])] }]);
        expect(stats).toMatchObject({ exercises: 1, sets: 3, plannedSets: 6, completion: 0.5 });
    });
    it('Zusatzsätze heben den Anteil nicht über 1; ohne Plan gilt Geloggtes als voll', () => {
        expect(summaryStats([{ exercises: [ex(1, [set(1), set(2)])] }]).completion).toBe(1);
        expect(summaryStats([{ exercises: [ex(null, [set(1)])] }]).completion).toBe(1);
        expect(summaryStats([]).completion).toBe(0);
    });
});

import { formatVolume } from '@/lib/session-summary-stats';

describe('formatVolume', () => {
    it('unter einer Tonne: ganze Kilogramm ohne Tausendertrenner', () => {
        expect(formatVolume(0, 'de')).toBe('0 kg');
        expect(formatVolume(849.6, 'de')).toBe('850 kg');
        expect(formatVolume(999.4, 'en')).toBe('999 kg');
    });
    it('ab einer Tonne: Tonnen mit einer Nachkommastelle, Dezimalzeichen nach Sprache', () => {
        expect(formatVolume(3438, 'de')).toBe('3,4 t');
        expect(formatVolume(3438, 'de-DE')).toBe('3,4 t');
        expect(formatVolume(3438, 'en')).toBe('3.4 t');
        expect(formatVolume(15700, 'en-US')).toBe('15.7 t');
    });
    it('rundet an der Grenze nicht auf 1000 kg', () => {
        expect(formatVolume(999.6, 'de')).toBe('1,0 t');
    });
});

import { formatPulse } from '@/lib/session-summary-stats';

describe('topWeightKg', () => {
    const kgEx = (sets: ReturnType<typeof set>[], target_load_type: string | null = 'kg') => ({ target_sets: 3, target_load_type, performed_sets: sets });
    it('höchstes Gewicht über alle kg-Übungen', () => {
        const stats = summaryStats([{ exercises: [
            kgEx([set(1, { performed_load_value: 80 }), set(2, { performed_load_value: 92.5 })]),
            kgEx([set(1, { performed_load_value: 40 })]),
        ] }]);
        expect(stats.topWeightKg).toBe(92.5);
    });
    it('RPE-Vorgabe wird in kg geloggt und zählt mit', () => {
        expect(summaryStats([{ exercises: [kgEx([set(1, { performed_load_value: 100 })], 'rpe')] }]).topWeightKg).toBe(100);
    });
    it('Werte anderer Einheiten (Pace) zählen nicht; ohne Gewicht 0', () => {
        expect(summaryStats([{ exercises: [kgEx([set(1, { performed_load_value: 300 })], 'pace')] }]).topWeightKg).toBe(0);
        expect(summaryStats([]).topWeightKg).toBe(0);
    });
});

describe('formatPulse', () => {
    it('formatiert je Kennzahl', () => {
        expect(formatPulse('volume', 3438, 'de')).toBe('3,4 t');
        expect(formatPulse('sets', 19, 'de')).toBe('19');
        expect(formatPulse('reps', 188, 'en')).toBe('188');
        expect(formatPulse('topWeight', 92.5, 'de')).toBe('92,5 kg');
        expect(formatPulse('topWeight', 100, 'en')).toBe('100 kg');
    });
});
