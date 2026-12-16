import { planUnitSwapUpdates, prescriptionForTarget, type SwapPrescription, type UnitSwapTarget } from '@/lib/swap-targets';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));

// Alternative aus einer W1-Quellzeile (4×6–8, kg → RPE 7 durch derivePrescription)
const alt: SwapPrescription = {
    target_sets: 4, target_reps_min: 6, target_reps_max: 8,
    target_duration_seconds: null, target_distance_meters: null,
    target_rest_seconds: 120, target_load_type: 'rpe', target_load_value: 7,
    is_amrap: false, target_rounds: null,
};

const target = (patch: Partial<UnitSwapTarget>): UnitSwapTarget => ({
    id: 't', week_index: 2, has_logged_sets: false,
    target_sets: 4, target_reps_min: 6, target_reps_max: 8,
    target_duration_seconds: null, target_distance_meters: null,
    target_rest_seconds: 120, target_load_type: 'kg', target_load_value: 80,
    target_rounds: null, is_amrap: false,
    ...patch,
});

describe('prescriptionForTarget', () => {
    it('gleiche Dosierung (W2) → genau die Vorgabe der Alternative', () => {
        expect(prescriptionForTarget(alt, target({}))).toEqual(alt);
    });

    it('W4 Deload: Deload-Sätze der Zielzeile bleiben, AMRAP aus, kein kg', () => {
        const amrapAlt = { ...alt, target_load_type: 'bodyweight', target_load_value: null, is_amrap: true };
        const p = prescriptionForTarget(amrapAlt, target({ week_index: 4, target_sets: 3, target_load_value: 72.5 }));
        expect(p.target_sets).toBe(3);
        expect(p.is_amrap).toBe(false);
        expect(p.target_load_type).toBe('bodyweight');
        expect(p.target_load_value).toBeNull();
        expect([p.target_reps_min, p.target_reps_max, p.target_rest_seconds]).toEqual([6, 8, 120]);
    });

    it('AMRAP bleibt außerhalb der Deload-Woche', () => {
        const amrapAlt = { ...alt, target_load_type: 'bodyweight', target_load_value: null, is_amrap: true };
        expect(prescriptionForTarget(amrapAlt, target({ week_index: 3 })).is_amrap).toBe(true);
    });

    it('B-Woche mit anderer Stufe: Wdh., Pause und Runden der Zielzeile', () => {
        const p = prescriptionForTarget(alt, target({ week_index: 3, target_reps_min: 8, target_reps_max: 10, target_rest_seconds: 90, target_rounds: 2 }));
        expect([p.target_reps_min, p.target_reps_max, p.target_rest_seconds, p.target_rounds]).toEqual([8, 10, 90, 2]);
    });

    it('RPE der Zielzeile bleibt (kein Downgrade, wie derivePrescription)', () => {
        expect(prescriptionForTarget(alt, target({ target_load_type: 'rpe', target_load_value: 8 })).target_load_value).toBe(8);
    });

    it('Messart folgt der Alternative: Dauer-Alternative nimmt die Sekunden der Zielzeile', () => {
        const timedAlt = { ...alt, target_reps_min: null, target_reps_max: null, target_duration_seconds: 30 };
        const p = prescriptionForTarget(timedAlt, target({ target_reps_min: null, target_reps_max: null, target_duration_seconds: 45 }));
        expect(p.target_duration_seconds).toBe(45);
        expect(p.target_reps_min).toBeNull();
        // Zielzeile auf Wdh. → Sekunden der Alternative, keine Wdh.
        const q = prescriptionForTarget(timedAlt, target({}));
        expect([q.target_duration_seconds, q.target_reps_min]).toEqual([30, null]);
    });
});

describe('planUnitSwapUpdates', () => {
    it('gruppiert gleiche Vorgaben, überspringt geloggte Ziele', () => {
        const { groups, skipped } = planUnitSwapUpdates(alt, [
            target({ id: 'w2' }),
            target({ id: 'w3', week_index: 3 }),
            target({ id: 'w4', week_index: 4, target_sets: 3 }),
            target({ id: 'w4b', week_index: 4, target_sets: 3, has_logged_sets: true }),
        ]);
        expect(skipped).toBe(1);
        expect(groups.map((g) => [g.ids, g.prescription.target_sets])).toEqual([[['w2', 'w3'], 4], [['w4'], 3]]);
    });

    it('keine Ziele → keine Updates', () => {
        expect(planUnitSwapUpdates(alt, [])).toEqual({ groups: [], skipped: 0 });
    });
});
