import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type PendingSet = {
    workout_session_id: string;
    workout_session_block_id: string;
    workout_session_block_exercise_id: string;
    set_number: number;
    side: string;
    performed_reps: number | null;
    performed_duration_seconds: number | null;
    performed_load_value: number | null;
    performed_rpe: number | null;
    performed_distance_meters: number | null;
};

type ActiveSessionState = {
    sessionId: string | null;
    exerciseIdx: number;
    currentSet: number;
    pendingSets: PendingSet[];
    // Startzeitpunkt vom Gerät — der Session-Logger startet auch ohne Netz und
    // trägt started_at beim Beenden nach. null bei Sessions des alten Screens.
    startedAt: string | null;
    // Session-Uhr (lib/session-clock): Summe abgeschlossener Pausen und Beginn
    // der laufenden. Wandert beim Beenden als paused_seconds an die Session.
    pausedMs: number;
    pausedAt: string | null;
};

type ActiveSessionActions = {
    initSession: (sessionId: string, exerciseIdx: number, currentSet: number) => void;
    setProgress: (exerciseIdx: number, currentSet: number) => void;
    logSets: (sets: PendingSet[]) => void;
    /** Session-Logger: bindet den Store an eine Session. Gleiche ID trägt nur ein
     *  fehlendes startedAt nach, eine andere ID verwirft die alten Sätze. */
    bindSession: (sessionId: string, startedAt: string) => void;
    /** Session-Logger: nimmt Sätze zurück — eine Seite, einen Satz oder die ganze Übung. */
    removeSets: (blockExerciseId: string, setNumber?: number, side?: string) => void;
    pauseClock: (nowIso: string) => void;
    resumeClock: (nowIso: string) => void;
    clear: () => void;
};

const INITIAL: ActiveSessionState = {
    sessionId: null,
    exerciseIdx: 0,
    currentSet: 1,
    pendingSets: [],
    startedAt: null,
    pausedMs: 0,
    pausedAt: null,
};

/** Persist-Migration: Stände vor Version 1 kennen kein startedAt — Sätze und
 *  Fortschritt einer laufenden Session bleiben erhalten. */
export function migrateActiveSession(persisted: unknown, _version: number): ActiveSessionState {
    return { ...INITIAL, ...(persisted as Partial<ActiveSessionState> | undefined) };
}

export const useActiveSessionStore = create<ActiveSessionState & ActiveSessionActions>()(
    persist(
        (set) => ({
            ...INITIAL,

            initSession: (sessionId, exerciseIdx, currentSet) =>
                set(state => {
                    // If resuming the same session, keep existing pending sets
                    if (state.sessionId === sessionId) {
                        return { exerciseIdx, currentSet };
                    }
                    // New session — reset everything
                    return { ...INITIAL, sessionId, exerciseIdx, currentSet };
                }),

            setProgress: (exerciseIdx, currentSet) =>
                set({ exerciseIdx, currentSet }),

            logSets: (sets) =>
                set(state => ({
                    pendingSets: [
                        // Replace any existing record for same (exercise_id, set_number, side)
                        ...state.pendingSets.filter(
                            existing => !sets.some(
                                s =>
                                    s.workout_session_block_exercise_id === existing.workout_session_block_exercise_id &&
                                    s.set_number === existing.set_number &&
                                    s.side === existing.side
                            )
                        ),
                        ...sets,
                    ],
                })),

            bindSession: (sessionId, startedAt) =>
                set(state => {
                    if (state.sessionId === sessionId) {
                        return { startedAt: state.startedAt ?? startedAt };
                    }
                    return { ...INITIAL, sessionId, startedAt };
                }),

            removeSets: (blockExerciseId, setNumber, side) =>
                set(state => ({
                    pendingSets: state.pendingSets.filter(
                        s =>
                            s.workout_session_block_exercise_id !== blockExerciseId ||
                            (setNumber !== undefined && s.set_number !== setNumber) ||
                            (side !== undefined && s.side !== side)
                    ),
                })),

            pauseClock: (nowIso) =>
                set(state => (state.pausedAt ? {} : { pausedAt: nowIso })),

            resumeClock: (nowIso) =>
                set(state => {
                    if (!state.pausedAt) return {};
                    const ms = Math.max(0, new Date(nowIso).getTime() - new Date(state.pausedAt).getTime());
                    return { pausedAt: null, pausedMs: state.pausedMs + ms };
                }),

            clear: () => set(INITIAL),
        }),
        {
            name: 'active-session',
            version: 1,
            migrate: migrateActiveSession,
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
