// „Für alle tauschen" in v3-Plänen (Final-Review I2): Die Ziele liefert
// fn_unit_swap_targets (dieselbe Stelle in allen Wochen-Vorlagen der Einheit,
// dort steht noch die alte Übung). Die Vorgabe der Alternative leitet der Server
// aus der Quellzeile ab (derivePrescription). Jede Zielzeile behält ihre eigene
// Wochen-Dosierung, die Alternative bestimmt nur Messart und Lastart:
//   - Sätze, Pause und Runden bleiben (Woche 4 hat schon die Deload-Sätze/-Runden)
//   - Wdh./Sekunden/Meter der Zielzeile, wenn sie dieselbe Messart hat
//   - RPE bleibt RPE der Zielzeile (wie derivePrescription: kein Downgrade)
//   - Woche 4: AMRAP aus (Spec 5.5, Ruling T14). Die −10 % betreffen nur kg; ein
//     Tausch setzt nie kg (kg → RPE), deloadLoad lässt RPE ebenso unverändert.

import type { SwapAlternative } from '@/lib/fetch-swap-alternatives';

export type SwapPrescription = SwapAlternative['prescription'];

export type UnitSwapTarget = {
    id: string;
    week_index: number;
    has_logged_sets: boolean;
    target_sets: number | null;
    target_reps_min: number | null;
    target_reps_max: number | null;
    target_duration_seconds: number | null;
    target_distance_meters: number | null;
    target_rest_seconds: number | null;
    target_load_type: string | null;
    target_load_value: number | null;
    target_rounds: number | null;
    is_amrap: boolean;
};

export const DELOAD_WEEK_INDEX = 4;

const positive = (v: number | null | undefined) => (v ?? 0) > 0;

/** Vorgabe der Alternative für eine Zielzeile, mit deren Wochen-Dosierung. */
export function prescriptionForTarget(alt: SwapPrescription, target: UnitSwapTarget): SwapPrescription {
    const p: SwapPrescription = {
        ...alt,
        target_sets: target.target_sets ?? alt.target_sets,
        target_rest_seconds: target.target_rest_seconds ?? alt.target_rest_seconds,
        target_rounds: target.target_rounds ?? alt.target_rounds,
    };
    if (positive(alt.target_duration_seconds)) {
        if (positive(target.target_duration_seconds)) p.target_duration_seconds = target.target_duration_seconds;
    } else if (positive(alt.target_distance_meters)) {
        if (positive(target.target_distance_meters)) p.target_distance_meters = target.target_distance_meters;
    } else if (positive(target.target_reps_min) || positive(target.target_reps_max)) {
        p.target_reps_min = target.target_reps_min ?? alt.target_reps_min;
        p.target_reps_max = target.target_reps_max ?? alt.target_reps_max;
    }
    if (alt.target_load_type === 'rpe' && target.target_load_type === 'rpe' && target.target_load_value != null) {
        p.target_load_value = target.target_load_value;
    }
    if (target.week_index === DELOAD_WEEK_INDEX) p.is_amrap = false;
    return p;
}

/**
 * Ziele ohne geloggte Sätze, gruppiert nach gleicher Vorgabe — je Gruppe ein
 * Update. `skipped` zählt die gesperrten Ziele (Teilerfolg im Toast).
 */
export function planUnitSwapUpdates(alt: SwapPrescription, targets: UnitSwapTarget[]): {
    groups: Array<{ ids: string[]; prescription: SwapPrescription }>;
    skipped: number;
} {
    const byKey = new Map<string, { ids: string[]; prescription: SwapPrescription }>();
    let skipped = 0;
    for (const t of targets) {
        if (t.has_logged_sets) { skipped++; continue; }
        const prescription = prescriptionForTarget(alt, t);
        const key = JSON.stringify(prescription);
        const group = byKey.get(key);
        if (group) group.ids.push(t.id);
        else byKey.set(key, { ids: [t.id], prescription });
    }
    return { groups: [...byKey.values()], skipped };
}
