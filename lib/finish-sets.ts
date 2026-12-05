import type { PendingSet } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';

/**
 * Sätze für den Upload beim Beenden: pro (Übung, Satz, Seite) der letzte
 * Eintrag, und nur Sätze von Übungen, die es in der Session noch gibt —
 * nach einem Tausch zeigt ein alter Satz sonst auf eine gelöschte Block-Übung
 * und der ganze Upsert scheitert am Fremdschlüssel.
 */
export function setsToUpload(pending: PendingSet[], exs: FlatExercise[]): PendingSet[] {
    const known = new Set(exs.map(ex => ex.id));
    const byKey = new Map<string, PendingSet>();
    for (const s of pending) {
        if (!known.has(s.workout_session_block_exercise_id)) continue;
        byKey.set(`${s.workout_session_block_exercise_id}|${s.set_number}|${s.side}`, s);
    }
    return [...byKey.values()];
}
