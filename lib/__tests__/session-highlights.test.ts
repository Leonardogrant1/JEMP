import type { ExerciseRecord } from '@/lib/exercise-records';
import { sessionHighlights, type HighlightExercise } from '@/lib/session-highlights';

const set = (load: number | null, reps: number | null, seconds: number | null = null) => ({
    set_number: 1, side: 'bilateral', performed_reps: reps, performed_load_value: load, performed_duration_seconds: seconds,
});
const ex = (id: string, sets: ReturnType<typeof set>[], target_load_type: string | null = 'kg'): HighlightExercise => ({
    exerciseId: id, name: id, target_load_type, performed_sets: sets.map((s, i) => ({ ...s, set_number: i + 1 })),
});

const rec = (o: Partial<ExerciseRecord>): ExerciseRecord => ({
    id: 'r', exercise_id: 'x', kind: 'max_weight', value: 100, previous_value: 90, load_value: 100, reps: 5,
    workout_session_id: 's', achieved_at: '2026-01-01T00:00:00Z', is_baseline: false, is_suspect: false, ...o,
});

describe('sessionHighlights', () => {
    it('bester Satz: höchstes Gewicht, bei Gleichstand die meisten Wiederholungen', () => {
        const [h] = sessionHighlights([ex('squat', [set(100, 5), set(110, 3), set(110, 4)])], []);
        expect(h).toMatchObject({ exerciseId: 'squat', top: { kind: 'load', loadKg: 110, reps: 4 }, sets: 3, reps: 12, milestone: null });
    });
    it('RPE-Vorgabe wird in kg geloggt — der beste Satz zeigt das Gewicht (auch Loaded Mobility)', () => {
        const [h] = sessionHighlights([ex('loaded_cossack_squat', [set(12, 8), set(16, 6)], 'rpe')], []);
        expect(h.top).toEqual({ kind: 'load', loadKg: 16, reps: 6 });
    });
    it('RPE-Übung mit mehr Gewicht steht vor der kg-Übung mit weniger', () => {
        const hs = sessionHighlights([ex('curl', [set(20, 10)], 'kg'), ex('squat', [set(100, 5)], 'rpe')], []);
        expect(hs.map(h => h.exerciseId)).toEqual(['squat', 'curl']);
    });
    it('ohne Gewicht zählen die Wiederholungen, ohne Wiederholungen die Sekunden', () => {
        const [pullUp] = sessionHighlights([ex('pull_up', [set(null, 8), set(null, 10)], 'bodyweight')], []);
        expect(pullUp.top).toEqual({ kind: 'reps', reps: 10 });
        const [plank] = sessionHighlights([ex('plank', [set(null, null, 30), set(null, null, 45)], 'bodyweight')], []);
        expect(plank.top).toEqual({ kind: 'seconds', seconds: 45 });
    });
    it('Gewichts-Bestwert der Session wird zum Meilenstein, mit Abstand zum alten', () => {
        const [h] = sessionHighlights([ex('squat', [set(110, 3)])], [rec({ exercise_id: 'squat', value: 110, previous_value: 105 })]);
        expect(h.milestone).toEqual({ recordId: 'r', kind: 'weight', value: 110, delta: 5, suspect: false });
    });
    it('Gewicht vor geschätztem Maximum vor Wiederholungen — ein Meilenstein je Übung', () => {
        const est = rec({ id: 'e', exercise_id: 'squat', kind: 'est_1rm', value: 104, previous_value: 99 });
        const weight = rec({ id: 'w', exercise_id: 'squat', value: 90, previous_value: 85 });
        expect(sessionHighlights([ex('squat', [set(90, 5)])], [est, weight])[0].milestone?.kind).toBe('weight');
        expect(sessionHighlights([ex('squat', [set(80, 8)])], [est])[0].milestone).toMatchObject({ kind: 'est_1rm', value: 104, delta: 5 });
        const reps = rec({ exercise_id: 'pull_up', kind: 'max_reps', value: 12, previous_value: 10 });
        expect(sessionHighlights([ex('pull_up', [set(null, 12)], 'bodyweight')], [reps])[0].milestone).toMatchObject({ kind: 'reps', delta: 2 });
    });
    it('Ausgangswert (erstes Mal) ist kein Meilenstein', () => {
        const baseline = rec({ exercise_id: 'squat', value: 100, previous_value: null, is_baseline: true });
        expect(sessionHighlights([ex('squat', [set(100, 3)])], [baseline])[0].milestone).toBeNull();
        expect(sessionHighlights([ex('squat', [set(100, 3)])], [])[0].milestone).toBeNull();
    });
    it('auffälliger Wert wird als solcher weitergegeben', () => {
        const typo = rec({ exercise_id: 'squat', value: 1000, previous_value: 100, is_suspect: true });
        expect(sessionHighlights([ex('squat', [set(1000, 3)])], [typo])[0].milestone).toMatchObject({ suspect: true });
    });
    it('Bestwerte anderer Übungen färben nicht ab', () => {
        expect(sessionHighlights([ex('squat', [set(100, 3)])], [rec({ exercise_id: 'bench' })])[0].milestone).toBeNull();
    });
    it('Meilensteine zuerst, dann nach Gewicht; ohne Meilensteine höchstens drei', () => {
        const all = [
            ex('a', [set(50, 5)]), ex('b', [set(120, 5)]), ex('c', [set(80, 5)]), ex('d', [set(60, 5)]),
            ex('pr', [set(20, 5)]),
        ];
        expect(sessionHighlights(all.slice(0, 4), []).map(h => h.exerciseId)).toEqual(['b', 'c', 'd']);
        expect(sessionHighlights(all, [rec({ exercise_id: 'pr', value: 20, previous_value: 15 })]).map(h => h.exerciseId)).toEqual(['pr', 'b', 'c']);
    });
    it('Übungen ohne geloggten Satz erscheinen nicht', () => {
        expect(sessionHighlights([ex('a', [])], [])).toEqual([]);
    });
});
