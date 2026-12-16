import { generationHoldRemaining, generationViewState } from '@/helpers/plan-generation-helpers';
import { supabase } from '@/services/supabase/client';
import { AppState, AppStateStatus } from 'react-native';
import { create } from 'zustand';

export type PlanGenerationJob = {
    id: string;
    user_id: string;
    workflow_id: string | null;
    status: string;
    phase_detail: string | null;
    error: string | null;
    plan_id: string | null;
    created_at: string | null;
    updated_at: string | null;
};

type PlanGenerationState = {
    job: PlanGenerationJob | null;
    isGenerating: boolean;
    isError: boolean;
    /** Lokaler Start (ms) einer in dieser App-Sitzung gestarteten Generierung */
    startedAt: number | null;
    /** Vor dem Start-Request aufrufen — aktiviert die Mindestdauer der Lade-Ansicht */
    markStarted: () => void;
    subscribe: (userId: string) => Promise<void>;
    unsubscribe: () => void;
    clear: () => void;
};


export const usePlanGenerationStore = create<PlanGenerationState>((set, get) => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let currentUserId: string | null = null;
    let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
    let holdTimer: ReturnType<typeof setTimeout> | null = null;

    function clearHoldTimer() {
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = null;
    }

    // Job-Stand übernehmen. completed hält die Ansicht (isGenerating) bis zur
    // Mindestdauer offen, wenn der Job in dieser App-Sitzung gestartet wurde;
    // error zeigt sofort den Fehlerzustand.
    function applyJob(job: PlanGenerationJob) {
        clearHoldTimer();
        const isError = job.status === 'error';
        const { startedAt } = get();
        const { finished } = generationViewState({ status: job.status, startedAt, now: Date.now() });
        set({ job, isGenerating: !finished && !isError, isError });
        if (job.status === 'completed' && !finished) {
            holdTimer = setTimeout(() => {
                holdTimer = null;
                if (get().job?.id === job.id) set({ isGenerating: false });
            }, generationHoldRemaining(startedAt, Date.now()));
        }
    }

    function startChannel(userId: string) {
        if (channel !== null) return;

        channel = supabase
            .channel(`plan-generation-${userId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'plan_generation_jobs',
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => applyJob(payload.new as PlanGenerationJob),
            )
            .subscribe();
    }

    async function rehydrate(userId: string) {
        // Re-fetch current job state in case we missed updates while backgrounded
        const { data } = await supabase
            .from('plan_generation_jobs')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (!data) return;
        applyJob(data);
    }

    return {
        job: null,
        isGenerating: false,
        isError: false,
        startedAt: null,

        markStarted: () => set({ startedAt: Date.now() }),

        subscribe: async (userId: string) => {
            currentUserId = userId;

            // Fetch current active job first
            const { data } = await supabase
                .from('plan_generation_jobs')
                .select('*')
                .eq('user_id', userId)
                .not('status', 'in', '(completed,error)')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

            if (data) {
                set({ job: data, isGenerating: true, isError: false });
            }

            startChannel(userId);

            // Re-subscribe and re-fetch on foreground to recover from dropped WS connection
            if (!appStateSubscription) {
                appStateSubscription = AppState.addEventListener('change', async (state: AppStateStatus) => {
                    if (state === 'active' && currentUserId) {
                        // Restart channel if it dropped
                        if (channel === null) {
                            startChannel(currentUserId);
                        }
                        // Re-fetch in case we missed the completed event while backgrounded
                        await rehydrate(currentUserId);
                    }
                });
            }
        },

        unsubscribe: () => {
            if (channel) {
                supabase.removeChannel(channel);
                channel = null;
            }
            if (appStateSubscription) {
                appStateSubscription.remove();
                appStateSubscription = null;
            }
            currentUserId = null;
        },

        clear: () => {
            clearHoldTimer();
            set({ job: null, isGenerating: false, isError: false, startedAt: null });
        },
    };
});
