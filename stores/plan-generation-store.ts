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
    /**
     * Vor dem Start-Request: Mindestdauer aktivieren und die Lade-Ansicht sofort
     * zeigen (optimistisch — v3 ist oft fertig, bevor ein Realtime-Event kommt)
     */
    markStarted: () => void;
    /** Nach erfolgreichem Start-Request: Job aktiv nachladen (auch wenn schon completed) */
    confirmStarted: (jobId: string | null) => Promise<void>;
    /** Start-Request fehlgeschlagen: optimistische Ansicht zurücknehmen */
    startFailed: () => void;
    subscribe: (userId: string) => Promise<void>;
    unsubscribe: () => void;
    /** Mit jobId nur, wenn noch dieser Job im Store steht (kein Löschen eines neuen Starts) */
    clear: (jobId?: string) => void;
};

// Vor der Job-ID aus der API-Antwort zählt ein Job zum laufenden Start, wenn er
// nicht deutlich vor dem lokalen Start angelegt wurde. Die Toleranz fängt eine
// abweichende Geräteuhr ab; alte completed-Jobs liegen Minuten bis Tage zurück.
const START_CLOCK_TOLERANCE_MS = 30_000;

/**
 * Gehört der Job zur laufenden Generierung? Ohne Start in dieser Sitzung zählt
 * jeder Job (bisheriges Verhalten). Mit Job-ID aus der API nur genau dieser,
 * davor alle, die nicht vor dem Start (minus Toleranz) angelegt wurden.
 */
/** Zeitstempel a echt älter als b? Unlesbare Werte zählen nie als älter. */
function isOlderUpdate(a: string | null, b: string | null): boolean {
    const ta = a ? Date.parse(a) : NaN;
    const tb = b ? Date.parse(b) : NaN;
    return !Number.isNaN(ta) && !Number.isNaN(tb) && ta < tb;
}

export function isJobOfCurrentStart(
    job: Pick<PlanGenerationJob, 'id' | 'created_at'>,
    startedAt: number | null,
    expectedJobId: string | null,
): boolean {
    if (startedAt == null) return true;
    if (expectedJobId) return job.id === expectedJobId;
    if (!job.created_at) return true;
    const created = Date.parse(job.created_at);
    return Number.isNaN(created) || created >= startedAt - START_CLOCK_TOLERANCE_MS;
}


// Ein Job ohne Fortschritt seit 10 Minuten gilt als gescheitert. Sonst zeigt die
// App ihn bei jedem Start als laufend und sperrt Plan und Neustart (24.12.2026).
const STALE_JOB_MS = 10 * 60_000;

/** Millisekunden, bis der Job als hängend gilt; null = fertig, gescheitert oder ohne Zeitstempel */
function msUntilStale(job: Pick<PlanGenerationJob, 'status' | 'created_at' | 'updated_at'>, now: number): number | null {
    if (job.status === 'completed' || job.status === 'error') return null;
    const last = Date.parse(job.updated_at ?? job.created_at ?? '');
    return Number.isNaN(last) ? null : Math.max(0, last + STALE_JOB_MS - now);
}

export const usePlanGenerationStore = create<PlanGenerationState>((set, get) => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let currentUserId: string | null = null;
    let appStateSubscription: ReturnType<typeof AppState.addEventListener> | null = null;
    let holdTimer: ReturnType<typeof setTimeout> | null = null;
    // Job-ID aus der Start-Antwort; null = noch unbekannt (oder alte API)
    let expectedJobId: string | null = null;
    let staleTimer: ReturnType<typeof setTimeout> | null = null;

    function clearHoldTimer() {
        if (holdTimer) clearTimeout(holdTimer);
        holdTimer = null;
        if (staleTimer) clearTimeout(staleTimer);
        staleTimer = null;
    }

    // Job-Stand übernehmen. completed hält die Ansicht (isGenerating) bis zur
    // Mindestdauer offen, wenn der Job in dieser App-Sitzung gestartet wurde;
    // error zeigt sofort den Fehlerzustand.
    function applyJob(job: PlanGenerationJob) {
        const { startedAt, job: current } = get();
        // Alter Job (z. B. Rehydrate oder Initial-Fetch vor dem INSERT) überschreibt
        // keinen frisch gestarteten
        if (!isJobOfCurrentStart(job, startedAt, expectedJobId)) return;
        // Verspätete Antwort mit älterem Stand desselben Jobs (Fetch vs. Realtime)
        if (current?.id === job.id && isOlderUpdate(job.updated_at, current.updated_at)) return;
        clearHoldTimer();
        const untilStale = msUntilStale(job, Date.now());
        const isError = job.status === 'error' || untilStale === 0;
        const { finished } = generationViewState({ status: job.status, startedAt, now: Date.now() });
        set({ job, isGenerating: !finished && !isError, isError });
        if (untilStale) {
            staleTimer = setTimeout(() => {
                staleTimer = null;
                if (get().job?.id === job.id) set({ isGenerating: false, isError: true });
            }, untilStale);
        }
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

    async function fetchJob(jobId: string | null) {
        let query = supabase.from('plan_generation_jobs').select('*');
        query = jobId
            ? query.eq('id', jobId)
            : query.eq('user_id', currentUserId ?? '').order('created_at', { ascending: false }).limit(1);
        const { data } = await query.maybeSingle();
        return data;
    }

    return {
        job: null,
        isGenerating: false,
        isError: false,
        startedAt: null,

        markStarted: () => {
            clearHoldTimer();
            expectedJobId = null;
            set({ job: null, isGenerating: true, isError: false, startedAt: Date.now() });
        },

        confirmStarted: async (jobId: string | null) => {
            if (jobId) expectedJobId = jobId;
            // Realtime kann den Job verpassen, wenn er fertig ist, bevor der
            // Channel steht — deshalb den Stand nach dem Start selbst holen
            try {
                const data = await fetchJob(jobId);
                if (data) applyJob(data);
            } catch {
                // Realtime und Rehydrate bleiben als Weg zum Ergebnis
            }
        },

        startFailed: () => {
            clearHoldTimer();
            expectedJobId = null;
            set({ job: null, isGenerating: false, isError: false, startedAt: null });
        },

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

            // Hängende Jobs aus früheren Sitzungen gar nicht erst anzeigen
            if (data && msUntilStale(data, Date.now()) !== 0) applyJob(data);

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

        clear: (jobId?: string) => {
            if (jobId && get().job?.id !== jobId) return;
            clearHoldTimer();
            expectedJobId = null;
            set({ job: null, isGenerating: false, isError: false, startedAt: null });
        },
    };
});
