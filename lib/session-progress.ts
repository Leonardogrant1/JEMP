// Fortschritt der Session-Logger-Ansicht: ALLES wird aus den geloggten Sätzen
// abgeleitet — es gibt keinen gespeicherten Ablauf-Index (Spec 2026-12-01 §5).
// Sätze fremder Block-Übungen (z.B. nach einem Tausch) zählen nirgends mit,
// weil jede Funktion über die Übungen der Session iteriert, nie über die Sätze.

import { performedLoadUnit } from '@/helpers/format';
import { distancePrescription, isDurationMode, plannedSetCount } from '@/lib/prescription';
import type { PendingSet } from '@/stores/active-session-store';
import type { FlatExercise } from '@/stores/active-session-ui-store';

export type RowKind = 'load' | 'reps' | 'duration' | 'distance';
export type ExerciseStatus = 'open' | 'partial' | 'done';

/** Blöcke, deren Übungen nur einen Haken statt einer Satz-Tabelle bekommen. */
export const TICK_BLOCKS = new Set(['warmup', 'cooldown', 'mobility']);

/**
 * Loaded Mobility in der Mobility-Session wird wie eine Kraftübung geloggt
 * (Sätze, Wdh., ggf. Gewicht). Im Warm-up und Cooldown steht sie nie — dort
 * bleibt es beim Haken, falls ein Alt-Plan sie doch enthält.
 */
export function isLoadedMobility(ex: FlatExercise): boolean {
    return ex.blockType?.slug === 'mobility' && ex.exercise.mobility_type === 'loaded';
}

export function isTickExercise(ex: FlatExercise): boolean {
    return !!ex.blockType?.slug && TICK_BLOCKS.has(ex.blockType.slug) && !isLoadedMobility(ex);
}

export function isUnilateral(ex: FlatExercise): boolean {
    return ex.exercise.laterality === 'unilateral';
}

/**
 * Die Vorgabe gilt pro Seite — auch bei abwechselnden Übungen, die als EIN
 * Satz geloggt werden (dieselbe Regel wie resolveDosing im Generator).
 */
export function isPerSide(ex: { exercise?: { laterality?: string | null } | null }): boolean {
    return ex.exercise?.laterality === 'unilateral' || ex.exercise?.laterality === 'alternating';
}

export function rowKind(ex: FlatExercise): RowKind {
    if (isDurationMode(ex.exercise.measurement_type, ex)) return 'duration';
    if (distancePrescription(ex)) return 'distance';
    return performedLoadUnit(ex.target_load_type) !== '' ? 'load' : 'reps';
}

/** Haken-Zeilen klappen nur auf, wenn sie auf Zeit laufen (Timer in der Zeile). */
export function isExpandable(ex: FlatExercise): boolean {
    return !isTickExercise(ex) || rowKind(ex) === 'duration';
}

export function setsOf(ex: FlatExercise, pending: PendingSet[]): PendingSet[] {
    return pending.filter(s => s.workout_session_block_exercise_id === ex.id);
}

/** Einseitig gilt ein Satz erst mit BEIDEN Seiten als geloggt. */
export function isSetLogged(ex: FlatExercise, setNumber: number, pending: PendingSet[]): boolean {
    const sides = setsOf(ex, pending).filter(s => s.set_number === setNumber).map(s => s.side);
    if (sides.includes('bilateral')) return true;
    return isUnilateral(ex) && sides.includes('left') && sides.includes('right');
}

/** Geloggte GEPLANTE Sätze — Zusatzsätze heben den Zähler nicht über das Ziel. */
export function loggedSetCount(ex: FlatExercise, pending: PendingSet[]): number {
    const planned = plannedSetCount(ex);
    let count = 0;
    for (let n = 1; n <= planned; n++) {
        if (isSetLogged(ex, n, pending)) count++;
    }
    return count;
}

export function exerciseStatus(ex: FlatExercise, pending: PendingSet[]): ExerciseStatus {
    const logged = loggedSetCount(ex, pending);
    if (logged === 0) return 'open';
    return logged >= plannedSetCount(ex) ? 'done' : 'partial';
}

export function blockCounter(exs: FlatExercise[], pending: PendingSet[]): { done: number; total: number } {
    return {
        done: exs.filter(ex => exerciseStatus(ex, pending) === 'done').length,
        total: exs.length,
    };
}

/** Kennzahlen im Kopf — ohne Haken-Zeilen; Volumen nur bei echter kg-Last. */
export function sessionStats(
    exs: FlatExercise[],
    pending: PendingSet[],
): { loggedSets: number; plannedSets: number; volumeKg: number } {
    let loggedSets = 0;
    let plannedSets = 0;
    let volumeKg = 0;
    for (const ex of exs) {
        if (isTickExercise(ex)) continue;
        loggedSets += loggedSetCount(ex, pending);
        plannedSets += plannedSetCount(ex);
        if (performedLoadUnit(ex.target_load_type) !== 'kg') continue;
        for (const s of setsOf(ex, pending)) {
            volumeKg += (s.performed_load_value ?? 0) * (s.performed_reps ?? 0);
        }
    }
    return { loggedSets, plannedSets, volumeKg };
}

export function openSetCount(exs: FlatExercise[], pending: PendingSet[]): number {
    const { loggedSets, plannedSets } = sessionStats(exs, pending);
    return plannedSets - loggedSets;
}

/**
 * Nächste unfertige Übung mit Satz-Tabelle hinter `afterId` (mit Umlauf).
 * Haken-Zeilen klappen nie von selbst auf, auch die auf Zeit nicht — sonst
 * öffnet der Screen mitten im Warm-up statt als Überblick.
 */
export function nextOpenExerciseId(exs: FlatExercise[], pending: PendingSet[], afterId?: string): string | null {
    const start = afterId ? exs.findIndex(ex => ex.id === afterId) + 1 : 0;
    const ordered = [...exs.slice(start), ...exs.slice(0, start)];
    const next = ordered.find(ex => !isTickExercise(ex) && exerciseStatus(ex, pending) !== 'done');
    return next?.id ?? null;
}

export function isSideLogged(ex: FlatExercise, setNumber: number, side: string, pending: PendingSet[]): boolean {
    return setsOf(ex, pending).some(s => s.set_number === setNumber && s.side === side);
}

/**
 * Anzahl sichtbarer Satz-Zeilen: geplant + per „+ Satz" angehängt, mindestens
 * aber bis zum höchsten geloggten Satz — sonst wird ein geloggter Zusatzsatz
 * nach dem Wiederöffnen unsichtbar und lässt sich nicht mehr zurücknehmen.
 */
export function visibleSetCount(ex: FlatExercise, pending: PendingSet[], extraSets: number): number {
    const highestLogged = Math.max(0, ...setsOf(ex, pending).map(s => s.set_number));
    return Math.max(plannedSetCount(ex) + extraSets, highestLogged);
}

/**
 * ID einer ANDEREN, noch offenen Session, deren Sätze ungesichert auf dem
 * Gerät liegen — an eine neue Session zu binden würde sie verwerfen. Altlasten
 * einer nicht mehr offenen Session blockieren nicht (sonst hängt der User für
 * immer fest); solange der Plan lädt, wird vorsichtshalber blockiert.
 */
export function blockingSessionId(args: {
    storeSessionId: string | null;
    hasPendingSets: boolean;
    currentSessionId: string | null;
    planSessions: { id: string; status: string }[];
    planLoaded: boolean;
}): string | null {
    const { storeSessionId, hasPendingSets, currentSessionId, planSessions, planLoaded } = args;
    if (!storeSessionId || !hasPendingSets || !currentSessionId || storeSessionId === currentSessionId) return null;
    if (!planLoaded) return storeSessionId;
    const other = planSessions.find(s => s.id === storeSessionId);
    return other && (other.status === 'scheduled' || other.status === 'in_progress') ? storeSessionId : null;
}

/**
 * Was nach dem Abschluss von `doneId` aufklappt: die NÄCHSTE unfertige Übung
 * in Listenreihenfolge (mit Umlauf) — aber nur, wenn sie aufklappbar ist. Ist
 * sie eine reine Haken-Zeile, klappt nichts auf: der Fokus springt nie über
 * Unfertiges hinweg in einen späteren Block.
 */
export function nextAfterDone(exs: FlatExercise[], pending: PendingSet[], doneId: string): string | null {
    const start = exs.findIndex(ex => ex.id === doneId) + 1;
    const ordered = [...exs.slice(start), ...exs.slice(0, start)];
    const next = ordered.find(ex => exerciseStatus(ex, pending) !== 'done');
    return next && isExpandable(next) ? next.id : null;
}

function unfinishedAfter(exs: FlatExercise[], pending: PendingSet[], afterId: string | null): FlatExercise | undefined {
    const start = afterId ? exs.findIndex(ex => ex.id === afterId) + 1 : 0;
    const ordered = [...exs.slice(start), ...exs.slice(0, start)];
    return ordered.find(ex => ex.id !== afterId && exerciseStatus(ex, pending) !== 'done');
}

/**
 * Übung, die die Fußleiste zeigt: der Fokus, solange er unfertig ist — sonst
 * die nächste unfertige dahinter (mit Umlauf). Anders als beim Aufklappen
 * zählen Haken-Zeilen mit: das Warm-up gehört zum Ablauf.
 */
export function currentExerciseId(exs: FlatExercise[], pending: PendingSet[], focusId: string | null): string | null {
    const focus = focusId ? exs.find(ex => ex.id === focusId) : undefined;
    if (focus && exerciseStatus(focus, pending) !== 'done') return focus.id;
    return unfinishedAfter(exs, pending, focus?.id ?? null)?.id ?? null;
}

/** Ziel des Weiter-Knopfs: die nächste unfertige Übung hinter der aktuellen. */
export function upcomingExerciseId(exs: FlatExercise[], pending: PendingSet[], currentId: string | null): string | null {
    if (!currentId) return null;
    return unfinishedAfter(exs, pending, currentId)?.id ?? null;
}

/** Alles erledigt — jede Übung der Session, auch die Haken-Zeilen. Erst dann erscheint der Beenden-Knopf in der Fußleiste. */
export function allExercisesDone(exs: FlatExercise[], pending: PendingSet[]): boolean {
    return exs.length > 0 && exs.every(ex => exerciseStatus(ex, pending) === 'done');
}
