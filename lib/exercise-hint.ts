// Hinweis zur Ausführung über der Satz-Tabelle (Spec 2026-12-01 §4.5a): sagt,
// wie der Satz gemeint ist — damit niemand den Kraft-Block mit zu leichtem
// Gewicht abspult und den Plan dann als „nicht fordernd" empfindet.

import { isContentBlock } from '@/constants/blocks';
import { isLoadedMobility, rowKind } from '@/lib/session-progress';
import type { FlatExercise } from '@/stores/active-session-ui-store';

export type HintCase = 'strength_range' | 'plyo' | 'loaded_mobility';
export type ExerciseHint = { case: HintCase; params: { min?: number; max?: number; reps?: number } };

/** Solange weniger Sessions abgeschlossen sind, ist der Hinweis standardmäßig offen. */
export const HINT_OPEN_UNTIL_SESSIONS = 6;

// Blöcke ohne Kraft-Hinweis, obwohl sie Inhalts-Blöcke sind
const NO_STRENGTH_HINT = new Set(['plyo', 'conditioning', 'mobility', 'sprint', 'cod']);

// Reihenfolge = Priorität; ein weiterer Fall (Isometrie) kommt als Eintrag dazu
const RULES: ((ex: FlatExercise) => ExerciseHint | null)[] = [
    // Loaded Mobility mit Gewicht: Richtwert statt Steigerung — die Position zählt
    (ex) => (isLoadedMobility(ex) && rowKind(ex) === 'load' ? { case: 'loaded_mobility', params: {} } : null),
    (ex) => {
        if (ex.blockType?.slug !== 'plyo' || rowKind(ex) === 'duration') return null;
        const reps = ex.target_reps_min ?? ex.target_reps_max;
        return reps ? { case: 'plyo', params: { reps } } : null;
    },
    (ex) => {
        const slug = ex.blockType?.slug;
        if (!isContentBlock(slug) || NO_STRENGTH_HINT.has(slug!)) return null;
        const kind = rowKind(ex);
        if (kind !== 'load' && kind !== 'reps') return null;
        const { target_reps_min: min, target_reps_max: max } = ex;
        if (!min || !max || min === max) return null;
        return { case: 'strength_range', params: { min, max } };
    },
];

export function exerciseHint(ex: FlatExercise): ExerciseHint | null {
    for (const rule of RULES) {
        const hint = rule(ex);
        if (hint) return hint;
    }
    return null;
}

/** manual: die von Hand getroffene Wahl (null = nie umgeschaltet) gewinnt immer. */
export function hintOpenByDefault(completedSessions: number | undefined, manual: boolean | null): boolean {
    if (manual !== null) return manual;
    return completedSessions === undefined || completedSessions < HINT_OPEN_UNTIL_SESSIONS;
}
