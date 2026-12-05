import { supabase } from '@/services/supabase/client';
import { useInvalidate } from '@/queries/use-invalidate';
import { useMutation } from '@tanstack/react-query';
import type { Enums, TablesUpdate } from '@/database.types';

type SessionStatus = Enums<'session_status'>;

type UpdateSessionStatusParams = {
    sessionId: string;
    status: SessionStatus;
    // Session-Logger: Startzeitpunkt vom Gerät (Start ohne Netz wird nachgeholt).
    // Bei 'completed' nur mitgeben, wenn die Session noch kein started_at hat.
    startedAt?: string;
    // Session-Logger: pausierte Zeit der Session-Uhr, nur bei 'completed'.
    pausedSeconds?: number;
};

async function updateSessionStatus({ sessionId, status, startedAt, pausedSeconds }: UpdateSessionStatusParams) {
    const updates: TablesUpdate<'workout_sessions'> = { status };

    if (status === 'in_progress') {
        updates.started_at = startedAt ?? new Date().toISOString();
    } else if (status === 'completed') {
        updates.completed_at = new Date().toISOString();
        if (startedAt) updates.started_at = startedAt;
        if (pausedSeconds !== undefined) updates.paused_seconds = pausedSeconds;
    }

    const { data, error } = await supabase
        .from('workout_sessions')
        .update(updates)
        .eq('id', sessionId)
        .select('id, status')
        .single();

    if (error) throw error;
    return data;
}

export function useUpdateSessionStatus() {
    const { invalidatePlan, invalidateSessionDetail } = useInvalidate();

    return useMutation({
        mutationFn: updateSessionStatus,
        onSuccess: async (_data, { sessionId }) => {
            await Promise.all([
                invalidatePlan(),
                invalidateSessionDetail(sessionId),
            ]);
        },
    });
}
