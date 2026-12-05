import { bestMark, currentBests, isRecordBlock, type ExerciseRecord } from '@/lib/exercise-records';

const rec = (o: Partial<ExerciseRecord>): ExerciseRecord => ({
    id: 'r', exercise_id: 'squat', kind: 'max_weight', value: 100, previous_value: null, load_value: 100, reps: 5,
    workout_session_id: 's', achieved_at: '2026-01-01T00:00:00Z', is_baseline: false, is_suspect: false, ...o,
});

describe('currentBests', () => {
    it('nimmt je Übung und Art die jüngste Zeile, unabhängig von der Reihenfolge', () => {
        const bests = currentBests([
            rec({ id: 'new', value: 110, achieved_at: '2026-02-01T00:00:00Z' }),
            rec({ id: 'old', value: 100 }),
            rec({ id: 'est', kind: 'est_1rm', value: 120 }),
            rec({ id: 'other', exercise_id: 'bench', value: 80 }),
        ]);
        expect(bests.squat.max_weight?.id).toBe('new');
        expect(bests.squat.est_1rm?.id).toBe('est');
        expect(bests.bench.max_weight?.id).toBe('other');
    });
});

describe('bestMark', () => {
    const bests = { max_weight: rec({ value: 100, reps: 5 }), max_reps: rec({ kind: 'max_reps', value: 12 }) };
    it('Gewicht vor Wiederholungen', () => {
        expect(bestMark({ bests, blockSlug: 'lower_strength', sessionMode: 'full' })).toEqual({ kind: 'weight', loadKg: 100, reps: 5 });
        expect(bestMark({ bests: { max_reps: bests.max_reps }, blockSlug: 'accessory', sessionMode: null })).toEqual({ kind: 'reps', reps: 12 });
    });
    it('nur in Kraft-, Accessory- und Optional-Blöcken', () => {
        for (const slug of ['lower_strength', 'upper_strength', 'accessory', 'optional']) expect(isRecordBlock(slug)).toBe(true);
        for (const slug of ['warmup', 'cooldown', 'mobility', 'plyo', 'core', null]) {
            expect(bestMark({ bests, blockSlug: slug, sessionMode: 'full' })).toBeNull();
        }
    });
    it('nicht in reduzierten Sessions, nicht ohne Bestwert', () => {
        expect(bestMark({ bests, blockSlug: 'lower_strength', sessionMode: 'reduced' })).toBeNull();
        expect(bestMark({ bests: undefined, blockSlug: 'lower_strength', sessionMode: 'full' })).toBeNull();
        expect(bestMark({ bests: { est_1rm: rec({ kind: 'est_1rm' }) }, blockSlug: 'lower_strength', sessionMode: 'full' })).toBeNull();
    });
});
