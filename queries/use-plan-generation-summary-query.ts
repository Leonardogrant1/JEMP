import { summarizePlanRows, type PlanGenerationSummary, type PlanSummaryRow } from '@/helpers/plan-generation-helpers';
import { supabase } from '@/services/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './query-keys';

export type PlanGenerationSummaryResult = {
    generatorVersion: string | null;
    summary: PlanGenerationSummary | null;
};

/**
 * Zahlen für die Schritte der Lade-Ansicht (Task 24) aus dem gerade
 * gespeicherten Plan. Liest über RLS nur eigene Vorlagen; Altpläne (v2)
 * brauchen keine Zählung und bekommen nur die Version zurück.
 */
async function fetchPlanGenerationSummary(planId: string): Promise<PlanGenerationSummaryResult> {
    const { data: plan, error } = await supabase
        .from('workout_plans')
        .select('generator_version')
        .eq('id', planId)
        .maybeSingle();
    if (error) throw error;
    const generatorVersion = plan?.generator_version ?? null;
    if (generatorVersion !== 'v3') return { generatorVersion, summary: null };

    const { data: sessions, error: sessionsError } = await supabase
        .from('workout_plan_sessions')
        .select(`
            week_index,
            workout_plan_session_blocks (
                block_type:block_types ( slug ),
                workout_plan_session_block_exercises ( exercise_id )
            )
        `)
        .eq('plan_id', planId)
        .in('week_index', [1, 3]);
    if (sessionsError) throw sessionsError;

    const rows: PlanSummaryRow[] = (sessions ?? []).flatMap(s =>
        (s.workout_plan_session_blocks ?? []).flatMap(b =>
            (b.workout_plan_session_block_exercises ?? []).map(ex => ({
                week_index: s.week_index,
                block_slug: b.block_type?.slug ?? null,
                exercise_id: ex.exercise_id,
            })),
        ),
    );
    return { generatorVersion, summary: summarizePlanRows(rows) };
}

export function usePlanGenerationSummaryQuery(planId: string | null | undefined) {
    return useQuery({
        queryKey: queryKeys.planGenerationSummary(planId ?? undefined),
        queryFn: () => fetchPlanGenerationSummary(planId!),
        enabled: !!planId,
        staleTime: Infinity,
        retry: 1,
    });
}
