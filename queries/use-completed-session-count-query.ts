import { useCurrentUser } from '@/providers/current-user-provider';
import { supabase } from '@/services/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from './query-keys';

/** Zahl der abgeschlossenen Sessions des Users — steuert, ob Ausführungs-Hinweise standardmäßig offen sind. */
export function useCompletedSessionCountQuery() {
    const { profile } = useCurrentUser();
    const userId = profile?.id;
    return useQuery({
        queryKey: queryKeys.completedSessionCount(userId),
        queryFn: async () => {
            const { count, error } = await supabase
                .from('workout_sessions')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId!)
                .eq('status', 'completed');
            if (error) throw error;
            return count ?? 0;
        },
        enabled: !!userId,
        staleTime: 5 * 60 * 1000,
    });
}
