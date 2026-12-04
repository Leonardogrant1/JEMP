import { setsToUpload } from '@/lib/finish-sets';
import { mergeSetValues } from '@/lib/set-defaults';
import { makeExercise as ex, makeSet as set } from '@/lib/test-fixtures/session-logger';

describe('setsToUpload', () => {
    it('doppelte Schlüssel: der letzte Eintrag gewinnt', () => {
        const out = setsToUpload([set({ performed_reps: 5 }), set({ performed_reps: 7 })], [ex()]);
        expect(out).toHaveLength(1);
        expect(out[0].performed_reps).toBe(7);
    });
    it('Sätze fremder Block-Übungen fallen weg (Review Focus 2)', () => {
        const out = setsToUpload([set(), set({ workout_session_block_exercise_id: 'gone' })], [ex()]);
        expect(out.map(s => s.workout_session_block_exercise_id)).toEqual(['e1']);
    });
    it('leer bleibt leer', () => {
        expect(setsToUpload([], [ex()])).toEqual([]);
    });
});

describe('mergeSetValues', () => {
    const defaults = { load: 80, reps: 6, durationSeconds: null };
    it('Entwurf überschreibt die Vorbelegung feldweise', () => {
        expect(mergeSetValues(defaults, { reps: 8 }, undefined)).toEqual({ load: 80, reps: 8, durationSeconds: null });
    });
    it('ein geloggter Satz zeigt seine geloggten Werte', () => {
        expect(mergeSetValues(defaults, { reps: 8 }, set({ performed_load_value: 85, performed_reps: 4 })))
            .toEqual({ load: 85, reps: 4, durationSeconds: null });
    });
});
