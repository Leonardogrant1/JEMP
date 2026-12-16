import { summaryStats, type SummaryStats } from '@/lib/session-summary-stats';
import { supabase } from '@/services/supabase/client';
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
    const planSessionIds = await sameUnitPlanSessionIds(planSessionId);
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

/**
 * v3-Pläne haben je Wochentag vier Vorlagen (week_index 1–4, Spec 2026-12-15
 * §6) — jede Woche zeigt auf ihre eigene. Dieselbe Einheit sind daher alle
 * Vorlagen des Plans mit gleichem Wochentag und Session-Typ. Bei Altplänen
 * ist das genau die eine Vorlage.
 */
async function sameUnitPlanSessionIds(planSessionId: string): Promise<string[]> {
    const { data: template } = await supabase
        .from('workout_plan_sessions')
        .select('plan_id, day_of_week, session_type')
        .eq('id', planSessionId)
        .maybeSingle();
    if (!template?.plan_id) return [planSessionId];
    const { data: siblings } = await supabase
        .from('workout_plan_sessions')
        .select('id')
        .eq('plan_id', template.plan_id)
        .eq('day_of_week', template.day_of_week)
        .eq('session_type', template.session_type);
    const ids = (siblings ?? []).map((s) => s.id);
    return ids.includes(planSessionId) ? ids : [planSessionId, ...ids];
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
