// Persönliche Bestwerte je Übung (Tabelle user_exercise_records). Die Zeilen
// schreibt allein die Datenbank; hier nur Auswahl und Anzeige-Logik. Pure.

export type RecordKind = 'max_weight' | 'est_1rm' | 'max_reps';

export type ExerciseRecord = {
    id: string;
    exercise_id: string;
    kind: string;
    value: number;
    previous_value: number | null;
    load_value: number | null;
    reps: number | null;
    workout_session_id: string;
    achieved_at: string;
    is_baseline: boolean;
    is_suspect: boolean;
};

/** Blöcke, in denen Bestwerte geführt und im Logger als Marke gezeigt werden. */
const RECORD_BLOCKS = new Set(['lower_strength', 'upper_strength', 'accessory', 'optional']);

export function isRecordBlock(blockSlug: string | null | undefined): boolean {
    return !!blockSlug && RECORD_BLOCKS.has(blockSlug);
}

/** Aktueller Bestwert je Übung und Art = die jüngste Zeile. */
export function currentBests(rows: ExerciseRecord[]): Record<string, Partial<Record<RecordKind, ExerciseRecord>>> {
    const out: Record<string, Partial<Record<RecordKind, ExerciseRecord>>> = {};
    for (const row of rows) {
        const kind = row.kind as RecordKind;
        const byKind = (out[row.exercise_id] ??= {});
        const held = byKind[kind];
        if (!held || row.achieved_at > held.achieved_at) byKind[kind] = row;
    }
    return out;
}

/**
 * Marke zum Übertreffen im Logger: der schwerste Satz bzw. — ohne Gewicht —
 * die meisten Wiederholungen. Nur in Kraft-, Accessory- und Optional-Blöcken
 * und nicht in reduzierten Sessions (dort ist weniger der Plan).
 */
export function bestMark(args: {
    bests: Partial<Record<RecordKind, ExerciseRecord>> | undefined;
    blockSlug: string | null | undefined;
    sessionMode: string | null | undefined;
}): { kind: 'weight'; loadKg: number; reps: number | null } | { kind: 'reps'; reps: number } | null {
    if (!args.bests || !isRecordBlock(args.blockSlug) || args.sessionMode === 'reduced') return null;
    const weight = args.bests.max_weight;
    if (weight) return { kind: 'weight', loadKg: weight.value, reps: weight.reps };
    const reps = args.bests.max_reps;
    return reps ? { kind: 'reps', reps: reps.value } : null;
}
