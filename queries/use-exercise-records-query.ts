import { currentBests, type ExerciseRecord } from '@/lib/exercise-records';
import { supabase } from '@/services/supabase/client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './query-keys';

const RECORD_COLUMNS =
    'id, exercise_id, kind, value, previous_value, load_value, reps, workout_session_id, achieved_at, is_baseline, is_suspect';

/** Bestwerte, die EINE Session gesetzt hat — für die Meilensteine der Zusammenfassung. */
export function useSessionRecordsQuery(sessionId: string | undefined) {
    return useQuery({
        queryKey: queryKeys.sessionRecords(sessionId),
        queryFn: async (): Promise<ExerciseRecord[]> => {
            const { data, error } = await supabase
                .from('user_exercise_records')
                .select(RECORD_COLUMNS)
                .eq('workout_session_id', sessionId!);
            if (error) throw error;
            return data ?? [];
        },
        enabled: !!sessionId,
    });
}

/**
 * Aktuelle Bestwerte der Übungen einer Session — EINE Abfrage für den ganzen
 * Logger (alle Zeilen teilen sich den Key). RLS begrenzt auf den eigenen User.
 */
export function useExerciseBestsQuery(sessionId: string | undefined, exerciseIds: string[]) {
    return useQuery({
        queryKey: queryKeys.exerciseBests(sessionId),
        queryFn: async () => {
            const { data, error } = await supabase
                .from('user_exercise_records')
                .select(RECORD_COLUMNS)
                .in('exercise_id', exerciseIds);
            if (error) throw error;
            return currentBests(data ?? []);
        },
        enabled: !!sessionId && exerciseIds.length > 0,
    });
}

/** Verwirft einen Bestwert (z. B. Tippfehler); die Datenbank berechnet die Übung neu. */
export function useDismissExerciseRecord(sessionId: string | undefined) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (recordId: string) => {
            const { error } = await supabase.rpc('fn_dismiss_exercise_record', { p_record_id: recordId });
            if (error) throw error;
        },
        onSuccess: () => Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.sessionRecords(sessionId) }),
            queryClient.invalidateQueries({ queryKey: ['exercise-bests'] }),
        ]),
    });
}
