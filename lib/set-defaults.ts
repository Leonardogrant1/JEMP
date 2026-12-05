// Vorbelegung und Bau der Satz-Einträge für den Session-Logger (Spec 2026-12-01
// §4.4/§4.5). Ein Tipp auf den Kreis loggt den ANGEZEIGTEN Wert — die
// Vorbelegung landet also in der Historie und steuert den nächsten
// Gewichtsvorschlag. Darum: Spanne → Untergrenze, RPE-Ziel nie als Gewicht.

import { performedLoadUnit } from '@/helpers/format';
import type { PerformedSet } from '@/helpers/progression-suggestion';
import { plannedSetCount } from '@/lib/prescription';
import { isUnilateral, rowKind, setsOf } from '@/lib/session-progress';
import type { PendingSet } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';

export type SetValues = { load: number | null; reps: number | null; durationSeconds: number | null };
export type Side = 'bilateral' | 'left' | 'right';

/** Vorbelegung eines noch nicht geloggten Satzes: Session → letztes Mal → Ziel. */
export function defaultSetValues(
    ex: FlatExercise,
    setNumber: number,
    sessionSets: PendingSet[],
    previousSets: PerformedSet[],
): SetValues {
    const kind = rowKind(ex);
    if (kind === 'duration') return { load: null, reps: null, durationSeconds: ex.target_duration_seconds };
    if (kind === 'distance') return { load: null, reps: null, durationSeconds: null };

    const lastInSession = [...setsOf(ex, sessionSets)].sort((a, b) => b.set_number - a.set_number)[0] ?? null;
    const previous = previousSets.find(s => s.set_number === setNumber) ?? previousSets[previousSets.length - 1] ?? null;

    // target_load_value ist bei 'rpe' eine RPE-Zahl, kein Gewicht
    const targetLoad = ex.target_load_type === 'rpe' ? null : ex.target_load_value;
    const load = kind === 'load'
        ? lastInSession?.performed_load_value ?? previous?.performed_load_value ?? targetLoad ?? null
        : null;

    const targetReps = ex.is_amrap ? null : ex.target_reps_min ?? ex.target_reps_max;
    const reps = lastInSession?.performed_reps ?? previous?.performed_reps ?? targetReps ?? null;

    return { load, reps, durationSeconds: null };
}

/** true, wenn der Satz ohne Eingabe nicht geloggt werden darf (AMRAP ohne Wert). */
export function needsRepsInput(ex: FlatExercise, values: SetValues): boolean {
    const kind = rowKind(ex);
    return (kind === 'load' || kind === 'reps') && (values.reps == null || values.reps <= 0);
}

export function buildSet(args: {
    sessionId: string;
    ex: FlatExercise;
    setNumber: number;
    side: Side;
    values: SetValues;
}): PendingSet {
    const { sessionId, ex, setNumber, side, values } = args;
    const kind = rowKind(ex);
    const base = {
        workout_session_id: sessionId,
        workout_session_block_id: ex.blockId,
        workout_session_block_exercise_id: ex.id,
        set_number: setNumber,
        side,
        performed_rpe: null,
        performed_distance_meters: null,
    };
    if (kind === 'duration') {
        return { ...base, performed_reps: null, performed_duration_seconds: values.durationSeconds, performed_load_value: null };
    }
    if (kind === 'distance') {
        // Sprints werden wie bisher als Wiederholung geloggt — Zusammenfassung
        // und Historie bleiben unberührt (Spec §4.5)
        return { ...base, performed_reps: 1, performed_duration_seconds: null, performed_load_value: null };
    }
    return {
        ...base,
        performed_reps: values.reps,
        performed_duration_seconds: null,
        performed_load_value: performedLoadUnit(ex.target_load_type) !== '' ? values.load : null,
    };
}

/** Alle geplanten Sätze einer Haken-Zeile mit Zielwerten (beide Seiten bei einseitig). */
export function tickSets(sessionId: string, ex: FlatExercise): PendingSet[] {
    const sides: Side[] = isUnilateral(ex) ? ['left', 'right'] : ['bilateral'];
    const values: SetValues = {
        load: null,
        reps: ex.target_reps_min ?? ex.target_reps_max ?? 1,
        durationSeconds: ex.target_duration_seconds,
    };
    const sets: PendingSet[] = [];
    for (let n = 1; n <= plannedSetCount(ex); n++) {
        for (const side of sides) sets.push(buildSet({ sessionId, ex, setNumber: n, side, values }));
    }
    return sets;
}

/** Angezeigte Werte einer Zeile: geloggter Eintrag, sonst Entwurf über der Vorbelegung. */
export function mergeSetValues(
    defaults: SetValues,
    draft: Partial<SetValues> | undefined,
    logged: PendingSet | undefined,
): SetValues {
    if (logged) {
        return {
            load: logged.performed_load_value,
            reps: logged.performed_reps,
            durationSeconds: logged.performed_duration_seconds,
        };
    }
    return { ...defaults, ...draft };
}

/** Haken auf einer teilweise geloggten Zeile: nur die noch fehlenden Sätze/Seiten. */
export function missingTickSets(sessionId: string, ex: FlatExercise, pending: PendingSet[]): PendingSet[] {
    const own = setsOf(ex, pending);
    return tickSets(sessionId, ex).filter(
        t => !own.some(s => s.set_number === t.set_number && (s.side === t.side || s.side === 'bilateral')),
    );
}
