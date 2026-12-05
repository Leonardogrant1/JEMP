import type { SetValues, Side } from '@/lib/set-defaults';
import type { SessionDetail } from '@/queries/use-session-detail-query';
import type { FlatExercise } from '@/stores/active-session-ui-store';
import { create } from 'zustand';

// UI-Zustand des Session-Loggers (Spec 2026-12-01 §5). Bewusst NICHT persistiert:
// Fortschritt steckt allein in den pendingSets des active-session-store. Die
// Pausen-Felder (restSeconds, isResting) bleiben im alten UI-Store, weil der
// RestTimerProvider dorthin schreibt.

export type DraftKey = string;

export function draftKey(blockExerciseId: string, setNumber: number, side: Side): DraftKey {
    return `${blockExerciseId}|${setNumber}|${side}`;
}

export function parseDraftKey(key: DraftKey): { blockExerciseId: string; setNumber: number; side: Side } {
    const [blockExerciseId, setNumber, side] = key.split('|');
    return { blockExerciseId, setNumber: Number(setNumber), side: side as Side };
}

/** initial: der gerade angezeigte Wert — das Sheet startet damit. */
export type NumpadTarget = { key: DraftKey; field: 'load' | 'reps'; initial: number | null };

type SessionLoggerUIState = {
    session: SessionDetail | null;
    allExercises: FlatExercise[];
    expandedExerciseId: string | null;
    // Übung, die die Fußleiste zeigt — folgt dem Aufklappen, kann aber auch
    // eine Haken-Zeile sein, die nie aufklappt
    focusedExerciseId: string | null;
    // Geänderte, noch nicht geloggte Werte pro Satz/Seite
    // Bitte an den Screen, zu einer Übung zu scrollen. collapsingId: die Übung,
    // die im selben Zug zuklappt — ihr Platz fällt weg. Neues Objekt = neue Bitte.
    scrollRequest: { id: string; collapsingId: string | null } | null;
    drafts: Record<DraftKey, Partial<SetValues>>;
    // blockExerciseId → Anzahl per „+ Satz" angehängter Sätze
    extraSets: Record<string, number>;
    numpad: NumpadTarget | null;
    activeTimerKey: DraftKey | null;
    isCompleting: boolean;
    showCongrats: boolean;
};

type SessionLoggerUIActions = {
    setSession: (session: SessionDetail, allExercises: FlatExercise[]) => void;
    setExpanded: (id: string | null) => void;
    setFocused: (id: string | null) => void;
    /** VOR dem Umklappen aufrufen — merkt sich, welche Übung dabei zuklappt. */
    requestScroll: (id: string) => void;
    setDraft: (key: DraftKey, patch: Partial<SetValues>) => void;
    addExtraSet: (blockExerciseId: string) => void;
    openNumpad: (target: NumpadTarget) => void;
    closeNumpad: () => void;
    setActiveTimerKey: (key: DraftKey | null) => void;
    setIsCompleting: (v: boolean) => void;
    setShowCongrats: (v: boolean) => void;
    reset: () => void;
};

const INITIAL: SessionLoggerUIState = {
    session: null,
    allExercises: [],
    expandedExerciseId: null,
    focusedExerciseId: null,
    scrollRequest: null,
    drafts: {},
    extraSets: {},
    numpad: null,
    activeTimerKey: null,
    isCompleting: false,
    showCongrats: false,
};

export const useSessionLoggerUIStore = create<SessionLoggerUIState & SessionLoggerUIActions>()((set) => ({
    ...INITIAL,

    setSession: (session, allExercises) => set({ session, allExercises }),
    setExpanded: (expandedExerciseId) =>
        set(expandedExerciseId ? { expandedExerciseId, focusedExerciseId: expandedExerciseId } : { expandedExerciseId }),
    setFocused: (focusedExerciseId) => set({ focusedExerciseId }),
    requestScroll: (id) =>
        set(state => ({
            scrollRequest: { id, collapsingId: state.expandedExerciseId !== id ? state.expandedExerciseId : null },
        })),
    setDraft: (key, patch) =>
        set(state => ({ drafts: { ...state.drafts, [key]: { ...state.drafts[key], ...patch } } })),
    addExtraSet: (blockExerciseId) =>
        set(state => ({ extraSets: { ...state.extraSets, [blockExerciseId]: (state.extraSets[blockExerciseId] ?? 0) + 1 } })),
    openNumpad: (numpad) => set({ numpad }),
    closeNumpad: () => set({ numpad: null }),
    setActiveTimerKey: (activeTimerKey) => set({ activeTimerKey }),
    setIsCompleting: (isCompleting) => set({ isCompleting }),
    setShowCongrats: (showCongrats) => set({ showCongrats }),
    reset: () => set(INITIAL),
}));
