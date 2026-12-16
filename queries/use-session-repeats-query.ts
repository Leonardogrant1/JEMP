import { summaryStats, type SummaryStats } from '@/lib/session-summary-stats';
import { supabase } from '@/services/supabase/client';
import { fetchSameUnitPlanSessionIds } from './same-unit-plan-sessions';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './query-keys';

export type SessionRepeat = { id: string; completedAt: string; stats: SummaryStats };

type RepeatsArgs = {
    sessionId: string;
    userId: string;
    planSessionId: string;
    completedAt: string;
};

/** Wie viele frühere Durchgänge der Verlauf höchstens zeigt */
const MAX_REPEATS = 5;

/**
 * Frühere abgeschlossene Durchgänge derselben Einheit — dieselbe Plan-Session,
 * die sich im Plan wöchentlich wiederholt. Älteste zuerst. Der Filter liegt
 * auf workout_sessions selbst (user_id + completed_at treffen den Teilindex).
 */
async function fetchSessionRepeats({ sessionId, userId, planSessionId, completedAt }: RepeatsArgs): Promise<SessionRepeat[]> {
    // v3: alle Wochen-Vorlagen derselben Einheit (lib/plan-unit)
    const planSessionIds = await fetchSameUnitPlanSessionIds(planSessionId);
    const { data, error } = await supabase
        .from('workout_sessions')
        .select(`
            id, completed_at,
            workout_session_blocks (
                workout_session_block_exercises (
                    target_sets, target_load_type,
                    workout_session_performed_sets ( set_number, side, performed_reps, performed_load_value )
                )
            )
        `)
        .eq('user_id', userId)
        .eq('status', 'completed')
        .in('workout_plan_session_id', planSessionIds)
        .neq('id', sessionId)
        .lt('completed_at', completedAt)
        .order('completed_at', { ascending: false })
        .limit(MAX_REPEATS);

    if (error) throw error;

    return (data ?? [])
        .filter(s => s.completed_at !== null)
        .map(s => ({
            id: s.id,
            completedAt: s.completed_at!,
            stats: summaryStats((s.workout_session_blocks ?? []).map(b => ({
                exercises: (b.workout_session_block_exercises ?? []).map(ex => ({
                    target_sets: ex.target_sets,
                    target_load_type: ex.target_load_type,
                    performed_sets: ex.workout_session_performed_sets ?? [],
                })),
            }))),
        }))
        .reverse();
}

export function useSessionRepeatsQuery(session: {
    id: string;
    user_id: string | null;
    workout_plan_session_id: string | null;
    completed_at: string | null;
} | null | undefined) {
    const args = session?.user_id && session.workout_plan_session_id && session.completed_at
        ? { sessionId: session.id, userId: session.user_id, planSessionId: session.workout_plan_session_id, completedAt: session.completed_at }
        : null;
    return useQuery({
        queryKey: queryKeys.sessionRepeats(session?.id),
        queryFn: () => fetchSessionRepeats(args!),
        enabled: !!args,
        staleTime: 10 * 60 * 1000,
    });
}
