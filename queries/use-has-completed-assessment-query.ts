import { supabase } from '@/services/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './query-keys';

// Je ein Assessment abgeschlossen (über alle Zyklen, nicht nur die letzten 28 Tage)
async function fetchHasCompletedAssessment(userId: string): Promise<boolean> {
    const { count, error } = await supabase
        .from('user_assessments')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('status', 'completed');
    if (error) throw error;
    return (count ?? 0) > 0;
}

export function useHasCompletedAssessmentQuery(userId: string | undefined) {
    return useQuery({
        queryKey: queryKeys.hasCompletedAssessment(userId),
        queryFn: () => fetchHasCompletedAssessment(userId!),
        enabled: !!userId,
        staleTime: 5 * 60 * 1000,
    });
}
