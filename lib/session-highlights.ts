// Highlights der Session-Zusammenfassung: bester Satz je Übung und, wo die
// Session einen Bestwert gesetzt hat, ein Meilenstein. Pure.

import { performedLoadUnit } from '@/helpers/format';
import type { ExerciseRecord, RecordKind } from '@/lib/exercise-records';

type HighlightSet = {
    set_number: number;
    performed_reps: number | null;
    performed_load_value: number | null;
    performed_duration_seconds: number | null;
};

export type HighlightExercise = {
    exerciseId: string;
    name: string;
    target_load_type: string | null;
    performed_sets: HighlightSet[];
};

export type TopSet =
    | { kind: 'load'; loadKg: number; reps: number | null }
    | { kind: 'reps'; reps: number }
    | { kind: 'seconds'; seconds: number };

/**
 * Bestwert, den diese Session gesetzt hat (Zeile aus user_exercise_records).
 * suspect: mehr als 50 % über dem alten Bestwert — wird nicht gefeiert,
 * sondern zum Prüfen markiert. est_1rm ist ein geschätzter Wert.
 */
export type Milestone = {
    recordId: string;
    kind: 'weight' | 'est_1rm' | 'reps';
    value: number;
    delta: number;
    suspect: boolean;
};

export type Highlight = {
    exerciseId: string;
    name: string;
    top: TopSet;
    sets: number;
    reps: number;
    milestone: Milestone | null;
};

/** So viele Zeilen ohne Meilenstein-Anlass; Meilensteine dürfen die Liste verlängern. */
const BASE_COUNT = 3;
const MAX_COUNT = 5;

function topSet(ex: HighlightExercise): TopSet | null {
    // Auch RPE-Vorgaben werden in kg geloggt — dieselbe Regel wie im Logger
    const loaded = performedLoadUnit(ex.target_load_type) === 'kg'
        ? ex.performed_sets.filter(s => (s.performed_load_value ?? 0) > 0)
        : [];
    if (loaded.length > 0) {
        const best = loaded.reduce((a, b) => {
            const byLoad = b.performed_load_value! - a.performed_load_value!;
            if (byLoad !== 0) return byLoad > 0 ? b : a;
            return (b.performed_reps ?? 0) > (a.performed_reps ?? 0) ? b : a;
        });
        return { kind: 'load', loadKg: best.performed_load_value!, reps: best.performed_reps };
    }
    const reps = Math.max(0, ...ex.performed_sets.map(s => s.performed_reps ?? 0));
    if (reps > 0) return { kind: 'reps', reps };
    const seconds = Math.max(0, ...ex.performed_sets.map(s => s.performed_duration_seconds ?? 0));
    return seconds > 0 ? { kind: 'seconds', seconds } : null;
}

const KIND_ORDER: [RecordKind, Milestone['kind']][] = [['max_weight', 'weight'], ['est_1rm', 'est_1rm'], ['max_reps', 'reps']];

/** Höchstens ein Meilenstein je Übung: Gewicht vor geschätztem Maximum vor Wiederholungen. Ausgangswerte zählen nicht. */
function milestone(records: ExerciseRecord[]): Milestone | null {
    for (const [recordKind, kind] of KIND_ORDER) {
        const record = records.find(r => r.kind === recordKind && !r.is_baseline && r.previous_value !== null);
        if (!record) continue;
        return {
            recordId: record.id,
            kind,
            value: record.value,
            delta: Math.round((record.value - record.previous_value!) * 10) / 10,
            suspect: record.is_suspect,
        };
    }
    return null;
}

/** records: die Bestwert-Zeilen DIESER Session. */
export function sessionHighlights(exercises: HighlightExercise[], records: ExerciseRecord[]): Highlight[] {
    const all: Highlight[] = [];
    for (const ex of exercises) {
        const top = topSet(ex);
        if (!top) continue;
        all.push({
            exerciseId: ex.exerciseId,
            name: ex.name,
            top,
            // Links und rechts einer einseitigen Übung sind EIN Satz, wie im Logger
            sets: new Set(ex.performed_sets.map(s => s.set_number)).size,
            reps: ex.performed_sets.reduce((sum, s) => sum + (s.performed_reps ?? 0), 0),
            milestone: milestone(records.filter(r => r.exercise_id === ex.exerciseId)),
        });
    }
    const load = (h: Highlight) => (h.top.kind === 'load' ? h.top.loadKg : -1);
    // sort ist stabil: bei Gleichstand bleibt die Reihenfolge der Session
    const withMilestone = all.filter(h => h.milestone).sort((a, b) => load(b) - load(a));
    const rest = all.filter(h => !h.milestone).sort((a, b) => load(b) - load(a));
    const shown = withMilestone.slice(0, MAX_COUNT);
    return [...shown, ...rest.slice(0, Math.max(0, BASE_COUNT - shown.length))];
}
