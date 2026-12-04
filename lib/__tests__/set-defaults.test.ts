import { buildSet, defaultSetValues, needsRepsInput, tickSets } from '@/lib/set-defaults';
import { makeExercise as ex, makeSet as set } from '@/lib/test-fixtures/session-logger';

const prev = (o = {}) => ({ set_number: 1, performed_reps: 7, performed_load_value: 80, performed_duration_seconds: null, ...o });

describe('defaultSetValues', () => {
    it('Spanne ohne Historie → Untergrenze, Gewicht aus dem Ziel', () => {
        expect(defaultSetValues(ex(), 1, [], [])).toEqual({ load: 80, reps: 6, durationSeconds: null });
    });
    it('letztes Mal schlägt den Zielwert', () => {
        expect(defaultSetValues(ex({ target_load_value: 60 }), 1, [], [prev()])).toEqual({ load: 80, reps: 7, durationSeconds: null });
    });
    it('Satz dieser Session schlägt letztes Mal', () => {
        const session = [set({ set_number: 1, performed_load_value: 82.5, performed_reps: 5 })];
        expect(defaultSetValues(ex(), 2, session, [prev()])).toEqual({ load: 82.5, reps: 5, durationSeconds: null });
    });
    it('RPE-Zielwert wird nie als Gewicht vorbelegt', () => {
        expect(defaultSetValues(ex({ target_load_type: 'rpe', target_load_value: 8 }), 1, [], []).load).toBeNull();
        expect(defaultSetValues(ex({ target_load_type: 'rpe', target_load_value: 8 }), 1, [], [prev()]).load).toBe(80);
    });
    it('ohne Last-Einheit bleibt das Gewicht leer', () => {
        expect(defaultSetValues(ex({ target_load_type: null, target_load_value: null }), 1, [], [prev()]).load).toBeNull();
    });
    it('Dauer-Übung: Zielzeit', () => {
        const e = ex({ measurement: 'duration', target_duration_seconds: 45, target_reps_min: null, target_reps_max: null });
        expect(defaultSetValues(e, 1, [], [])).toEqual({ load: null, reps: null, durationSeconds: 45 });
    });
});

describe('needsRepsInput (AMRAP)', () => {
    const amrap = ex({ is_amrap: true, target_reps_min: null, target_reps_max: null });
    it('ohne Vorwert muss eingegeben werden', () => {
        const v = defaultSetValues(amrap, 1, [], []);
        expect(v.reps).toBeNull();
        expect(needsRepsInput(amrap, v)).toBe(true);
    });
    it('mit Vorwert nicht', () => {
        const v = defaultSetValues(amrap, 1, [], [prev({ performed_reps: 12 })]);
        expect(v.reps).toBe(12);
        expect(needsRepsInput(amrap, v)).toBe(false);
    });
    it('Dauer- und Distanz-Zeilen brauchen nie Wdh.', () => {
        const d = ex({ measurement: 'duration', target_duration_seconds: 30, target_reps_min: null, target_reps_max: null });
        expect(needsRepsInput(d, defaultSetValues(d, 1, [], []))).toBe(false);
    });
});

describe('buildSet', () => {
    it('Last-Satz trägt Werte und Schlüssel', () => {
        expect(buildSet({ sessionId: 's1', ex: ex(), setNumber: 2, side: 'bilateral', values: { load: 82.5, reps: 6, durationSeconds: null } }))
            .toEqual(set({ set_number: 2, performed_load_value: 82.5, performed_reps: 6 }));
    });
    it('Distanz-Zeile loggt eine Wiederholung, keine Distanz', () => {
        const s = buildSet({ sessionId: 's1', ex: ex({ target_distance_meters: 20 }), setNumber: 1, side: 'bilateral', values: { load: null, reps: null, durationSeconds: null } });
        expect(s.performed_reps).toBe(1);
        expect(s.performed_distance_meters).toBeNull();
    });
    it('Dauer-Satz trägt nur die Zeit', () => {
        const e = ex({ measurement: 'duration', target_duration_seconds: 45 });
        const s = buildSet({ sessionId: 's1', ex: e, setNumber: 1, side: 'left', values: { load: 20, reps: 5, durationSeconds: 40 } });
        expect(s).toMatchObject({ side: 'left', performed_duration_seconds: 40, performed_reps: null, performed_load_value: null });
    });
});

describe('tickSets', () => {
    const warm = { block: 'warmup', target_sets: 2, target_load_type: null, target_load_value: null };
    it('beidseitig: ein Eintrag pro geplantem Satz mit Ziel-Wdh.', () => {
        const sets = tickSets('s1', ex(warm));
        expect(sets).toHaveLength(2);
        expect(sets[1]).toMatchObject({ set_number: 2, side: 'bilateral', performed_reps: 6, performed_load_value: null });
    });
    it('einseitig: beide Seiten', () => {
        const sets = tickSets('s1', ex({ ...warm, laterality: 'unilateral' }));
        expect(sets.map(s => `${s.set_number}${s.side}`)).toEqual(['1left', '1right', '2left', '2right']);
    });
    it('auf Zeit: Zieldauer statt Wdh.', () => {
        const sets = tickSets('s1', ex({ ...warm, measurement: 'duration', target_duration_seconds: 45, target_reps_min: null, target_reps_max: null }));
        expect(sets[0]).toMatchObject({ performed_duration_seconds: 45, performed_reps: null });
    });
});
