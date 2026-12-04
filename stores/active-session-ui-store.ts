import type { SessionDetail } from '@/queries/use-session-detail-query';
import { create } from 'zustand';

// ── Types ────────────────────────────────────────────────────────────────────

export type FlatExercise = {
    id: string;
    // Referenz auf den Plan-Baustein — für den Swap-Scope (überall oder nur
    // dieses Vorkommen); leer bei ad-hoc eingefügten/bereits ersetzten Übungen.
    workout_plan_session_block_exercise_id: string | null;
    blockId: string;
    blockType: { slug: string } | null;
    exercise: {
        id: string;
        name: string;
        body_region: string | null;
        movement_pattern: string | null;
        youtube_url: string | null;
        thumbnail_storage_path: string | null;
        video_storage_path: string | null;
        laterality: string;
        measurement_type: string;
        /** dynamic | static | loaded — nur bei Mobility-Übungen gesetzt */
        mobility_type?: string | null;
        category: { slug: string } | null;
        equipment: { slug: string; name_i18n: Record<string, string> | null }[];
    };
    target_sets: number | null;
    target_reps_min: number | null;
    target_reps_max: number | null;
    target_duration_seconds: number | null;
    target_rest_seconds: number | null;
    target_distance_meters: number | null;
    target_rounds: number | null;
    target_load_type: string | null;
    target_load_value: number | null;
    /** Was die Last-Auflösung gesetzt hat; source 'hint' = keine Zahl, nur Hinweis. */
    resolved_load?: unknown;
    is_amrap: boolean;
};

type PreviousSet = { reps: string; load: string; repsRight?: string };

// ── State ─────────────────────────────────────────────────────────────────────

type ActiveSessionUIState = {
    // Server data
    session: SessionDetail | null;
    allExercises: FlatExercise[];

    // Input fields
    reps: string;
    load: string;
    repsLeft: string;
    repsRight: string;
    loadLeft: string;
    loadRight: string;

    // Display
    previousSet: PreviousSet | null;
    suggestionHint: string | null;

    // Rest timer
    restSeconds: number;
    totalRestSeconds: number;
    isResting: boolean;



    // UI flow
    initialized: boolean;
    isCompleting: boolean;
    showCongrats: boolean;
    showLogSheet: boolean;
    showExerciseComplete: boolean;
};

// ── Actions ───────────────────────────────────────────────────────────────────

type ActiveSessionUIActions = {
    setSession: (session: SessionDetail, allExercises: FlatExercise[]) => void;

    setReps: (v: string) => void;
    setLoad: (v: string) => void;
    setRepsLeft: (v: string) => void;
    setRepsRight: (v: string) => void;
    setLoadLeft: (v: string) => void;
    setLoadRight: (v: string) => void;

    setPreviousSet: (v: PreviousSet | null) => void;
    setSuggestionHint: (v: string | null) => void;

    setRestSeconds: (v: number | ((prev: number) => number)) => void;
    setTotalRestSeconds: (v: number | ((prev: number) => number)) => void;
    setIsResting: (v: boolean) => void;

    setInitialized: (v: boolean) => void;
    setIsCompleting: (v: boolean) => void;
    setShowCongrats: (v: boolean) => void;
    setShowLogSheet: (v: boolean) => void;
    setShowExerciseComplete: (v: boolean) => void;

    resetInputs: () => void;
    reset: () => void;
};

// ── Initial state ─────────────────────────────────────────────────────────────

const INITIAL: ActiveSessionUIState = {
    session: null,
    allExercises: [],
    reps: '',
    load: '',
    repsLeft: '',
    repsRight: '',
    loadLeft: '',
    loadRight: '',
    previousSet: null,
    suggestionHint: null,
    restSeconds: 0,
    totalRestSeconds: 0,
    isResting: false,
    initialized: false,
    isCompleting: false,
    showCongrats: false,
    showLogSheet: false,
    showExerciseComplete: false,
};

// ── Store ─────────────────────────────────────────────────────────────────────

export const useActiveSessionUIStore = create<ActiveSessionUIState & ActiveSessionUIActions>()(
    (set) => ({
        ...INITIAL,

        setSession: (session, allExercises) => set({ session, allExercises }),

        setReps: (reps) => set({ reps }),
        setLoad: (load) => set({ load }),
        setRepsLeft: (repsLeft) => set({ repsLeft }),
        setRepsRight: (repsRight) => set({ repsRight }),
        setLoadLeft: (loadLeft) => set({ loadLeft }),
        setLoadRight: (loadRight) => set({ loadRight }),

        setPreviousSet: (previousSet) => set({ previousSet }),
        setSuggestionHint: (suggestionHint) => set({ suggestionHint }),

        setRestSeconds: (v) =>
            set(s => ({ restSeconds: typeof v === 'function' ? v(s.restSeconds) : v })),
        setTotalRestSeconds: (v) =>
            set(s => ({ totalRestSeconds: typeof v === 'function' ? v(s.totalRestSeconds) : v })),
        setIsResting: (isResting) => set({ isResting }),



        setInitialized: (initialized) => set({ initialized }),
        setIsCompleting: (isCompleting) => set({ isCompleting }),
        setShowCongrats: (showCongrats) => set({ showCongrats }),
        setShowLogSheet: (showLogSheet) => set({ showLogSheet }),
        setShowExerciseComplete: (showExerciseComplete) => set({ showExerciseComplete }),

        resetInputs: () => set({
            reps: '', load: '', repsLeft: '', repsRight: '', loadLeft: '', loadRight: '',
        }),

        reset: () => set(INITIAL),
    })
);
