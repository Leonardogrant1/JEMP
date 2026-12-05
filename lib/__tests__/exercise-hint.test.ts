import { exerciseHint, hintOpenByDefault } from '@/lib/exercise-hint';
import { makeExercise as ex } from '@/lib/test-fixtures/session-logger';

describe('exerciseHint', () => {
    it('Kraft mit Spanne', () => {
        expect(exerciseHint(ex())).toEqual({ case: 'strength_range', params: { min: 6, max: 8 } });
        expect(exerciseHint(ex({ block: 'accessory', target_load_type: null }))).toEqual({ case: 'strength_range', params: { min: 6, max: 8 } });
    });
    it('feste Zahl oder fehlende Grenze → kein Kraft-Hinweis', () => {
        expect(exerciseHint(ex({ target_reps_min: 5, target_reps_max: 5 }))).toBeNull();
        expect(exerciseHint(ex({ target_reps_min: null, target_reps_max: 8 }))).toBeNull();
    });
    it('Plyo mit fester Zahl', () => {
        expect(exerciseHint(ex({ block: 'plyo', target_reps_min: 5, target_reps_max: 5 }))).toEqual({ case: 'plyo', params: { reps: 5 } });
        expect(exerciseHint(ex({ block: 'plyo', target_reps_min: 3, target_reps_max: 5 }))).toEqual({ case: 'plyo', params: { reps: 3 } });
    });
    it('Plyo auf Zeit oder ohne Wdh. → nichts', () => {
        expect(exerciseHint(ex({ block: 'plyo', measurement: 'duration', target_duration_seconds: 20 }))).toBeNull();
        expect(exerciseHint(ex({ block: 'plyo', target_reps_min: null, target_reps_max: null }))).toBeNull();
    });
    it('Warm-up, Conditioning, Sprint, Mobility, COD → nichts', () => {
        for (const block of ['warmup', 'cooldown', 'conditioning', 'sprint', 'mobility', 'cod']) {
            expect(exerciseHint(ex({ block }))).toBeNull();
        }
    });
    it('Übung auf Zeit im Kraftblock → nichts (Isometrie kommt später)', () => {
        expect(exerciseHint(ex({ measurement: 'duration', target_duration_seconds: 30 }))).toBeNull();
    });
});

describe('hintOpenByDefault', () => {
    it('offen, solange die Zahl unbekannt oder unter sechs ist', () => {
        expect(hintOpenByDefault(undefined, null)).toBe(true);
        expect(hintOpenByDefault(5, null)).toBe(true);
        expect(hintOpenByDefault(6, null)).toBe(false);
    });
    it('die manuelle Wahl gewinnt', () => {
        expect(hintOpenByDefault(20, true)).toBe(true);
        expect(hintOpenByDefault(0, false)).toBe(false);
    });
});

describe('exerciseHint — Loaded Mobility', () => {
    const loaded = { block: 'mobility', mobilityType: 'loaded' } as const;
    it('mit Gewicht → Richtwert-Hinweis', () => {
        expect(exerciseHint(ex({ ...loaded, target_load_type: 'rpe', target_load_value: 4 }))).toEqual({ case: 'loaded_mobility', params: {} });
    });
    it('mit Band oder ohne Gewicht → kein Hinweis', () => {
        expect(exerciseHint(ex({ ...loaded, target_load_type: 'bodyweight', target_load_value: null }))).toBeNull();
    });
    it('Loaded-Übung im Kraftblock behält den Kraft-Hinweis', () => {
        expect(exerciseHint(ex({ block: 'lower_strength', mobilityType: 'loaded' }))?.case).toBe('strength_range');
    });
});
