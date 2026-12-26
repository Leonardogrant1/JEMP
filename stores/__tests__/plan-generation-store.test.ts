// Start-Ablauf der Lade-Ansicht (Task 24, Fix-Runde 1): v3 ist fertig, bevor
// der Realtime-Channel steht. Der Store muss den Job nach dem Start selbst
// holen, alte Jobs ignorieren und bei API-Fehler zurücknehmen.
jest.mock('@/services/supabase/client', () => ({
    supabase: {
        auth: { getSession: jest.fn() },
        from: jest.fn(),
        channel: jest.fn(),
        removeChannel: jest.fn(),
    },
}));

import { startPlanGeneration } from '@/lib/start-plan-generation';
import { supabase } from '@/services/supabase/client';
import { isJobOfCurrentStart, usePlanGenerationStore, type PlanGenerationJob } from '@/stores/plan-generation-store';

const mocked = supabase as unknown as {
    auth: { getSession: jest.Mock };
    from: jest.Mock;
    channel: jest.Mock;
    removeChannel: jest.Mock;
};

const T0 = Date.parse('2026-12-16T16:18:28.000Z');
let jobs: PlanGenerationJob[] = [];
let realtime: ((payload: { new: PlanGenerationJob }) => void) | null = null;

function job(id: string, status: string, createdAt: number, updatedAt = createdAt): PlanGenerationJob {
    return {
        id, user_id: 'u1', workflow_id: null, status, phase_detail: null, error: null,
        plan_id: status === 'completed' ? `plan-${id}` : null,
        created_at: new Date(createdAt).toISOString(), updated_at: new Date(updatedAt).toISOString(),
    };
}

// Kleine In-Memory-Tabelle hinter der Query-Kette (eq / not in / order / limit / maybeSingle)
function queryBuilder() {
    const filters: ((j: PlanGenerationJob) => boolean)[] = [];
    const b: any = {
        select: () => b,
        eq: (col: keyof PlanGenerationJob, val: unknown) => { filters.push(j => j[col] === val); return b; },
        not: (col: keyof PlanGenerationJob, _op: string, list: string) => {
            const values = list.replace(/[()]/g, '').split(',');
            filters.push(j => !values.includes(String(j[col])));
            return b;
        },
        order: () => b,
        limit: () => b,
        maybeSingle: async () => {
            const rows = jobs.filter(j => filters.every(f => f(j)))
                .sort((a, c) => Date.parse(c.created_at!) - Date.parse(a.created_at!));
            return { data: rows[0] ?? null, error: null };
        },
    };
    return b;
}

function mockApi(response: { ok: boolean; status?: number; body?: unknown }, onCall?: () => void) {
    (global as any).fetch = jest.fn(async () => {
        onCall?.();
        return { ok: response.ok, status: response.status ?? 200, json: async () => response.body ?? {} };
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
    jobs = [];
    realtime = null;
    mocked.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' }, access_token: 't' } } });
    mocked.from.mockImplementation(() => queryBuilder());
    mocked.channel.mockImplementation(() => {
        const ch: any = {
            on: (_e: string, _f: unknown, cb: typeof realtime) => { realtime = cb; return ch; },
            subscribe: () => ch,
        };
        return ch;
    });
    usePlanGenerationStore.getState().unsubscribe();
    usePlanGenerationStore.getState().clear();
});

afterEach(() => {
    jest.useRealTimers();
});

describe('startPlanGeneration + Store', () => {
    it('Job schon completed, bevor ein Realtime-Event kommt: Ansicht steht und hält 7 s', async () => {
        // Worker ist in < 1 s fertig — der Job liegt bei der API-Antwort schon completed vor
        let generatingAtApiCall = false;
        mockApi({ ok: true, body: { job_id: 'new' } }, () => {
            generatingAtApiCall = usePlanGenerationStore.getState().isGenerating;
            jobs.push(job('new', 'completed', T0 + 100, T0 + 900));
        });
        await startPlanGeneration();
        expect(generatingAtApiCall).toBe(true); // optimistisch, vor jedem Event

        let s = usePlanGenerationStore.getState();
        expect(s.job?.id).toBe('new');
        expect(s.job?.status).toBe('completed');
        expect(s.isGenerating).toBe(true);

        jest.advanceTimersByTime(6999);
        expect(usePlanGenerationStore.getState().isGenerating).toBe(true);
        jest.advanceTimersByTime(1);
        s = usePlanGenerationStore.getState();
        expect(s.isGenerating).toBe(false);
        expect(s.job?.status).toBe('completed');
    });

    it('alter completed-Job zählt nicht als Ergebnis (Rehydrate/Realtime/alte API ohne job_id)', async () => {
        jobs.push(job('old', 'completed', T0 - 3_600_000));
        mockApi({ ok: true, body: {} }); // alte API: keine job_id, neuer Job noch nicht sichtbar
        await startPlanGeneration();

        let s = usePlanGenerationStore.getState();
        expect(s.job).toBeNull();
        expect(s.isGenerating).toBe(true);

        // Verspätetes Realtime-Event des alten Jobs wird ignoriert
        realtime?.({ new: job('old', 'completed', T0 - 3_600_000) });
        expect(usePlanGenerationStore.getState().job).toBeNull();

        // Der neue Job kommt über Realtime und läuft in die Mindestdauer
        jest.advanceTimersByTime(800);
        realtime?.({ new: job('new', 'completed', T0 + 200, T0 + 800) });
        s = usePlanGenerationStore.getState();
        expect(s.job?.id).toBe('new');
        expect(s.isGenerating).toBe(true);
        jest.advanceTimersByTime(6200);
        expect(usePlanGenerationStore.getState().isGenerating).toBe(false);
    });

    it('mit job_id aus der API zählt nur genau dieser Job', async () => {
        mockApi({ ok: true, body: { job_id: 'new' } }, () => { jobs.push(job('new', 'planning_week', T0 + 100)); });
        await startPlanGeneration();
        realtime?.({ new: job('other', 'completed', T0 + 50) });
        expect(usePlanGenerationStore.getState().job?.id).toBe('new');
    });

    it('API-Fehler: Ansicht zurückgenommen, Fehler geht an den Aufrufer (Toast)', async () => {
        mockApi({ ok: false, status: 403, body: { error: 'subscription_required' } });
        await expect(startPlanGeneration()).rejects.toThrow('subscription_required');
        const s = usePlanGenerationStore.getState();
        expect(s.isGenerating).toBe(false);
        expect(s.isError).toBe(false);
        expect(s.startedAt).toBeNull();
    });

    it('Netzwerkfehler: ebenfalls zurückgenommen', async () => {
        (global as any).fetch = jest.fn(async () => { throw new Error('offline'); });
        await expect(startPlanGeneration()).rejects.toThrow('offline');
        expect(usePlanGenerationStore.getState().isGenerating).toBe(false);
    });

    it('error-Status zeigt sofort den Fehlerzustand, ohne Mindestdauer', async () => {
        mockApi({ ok: true, body: { job_id: 'new' } }, () => { jobs.push(job('new', 'error', T0 + 100)); });
        await startPlanGeneration();
        const s = usePlanGenerationStore.getState();
        expect(s.isError).toBe(true);
        expect(s.isGenerating).toBe(false);
    });

    it('älterer Stand desselben Jobs überschreibt keinen neueren', async () => {
        mockApi({ ok: true, body: { job_id: 'new' } }, () => { jobs.push(job('new', 'completed', T0 + 100, T0 + 900)); });
        await startPlanGeneration();
        // Verspätetes Realtime-Event mit älterem Stand nach dem Nachlade-Fetch
        realtime?.({ new: job('new', 'planning_week', T0 + 100, T0 + 200) });
        expect(usePlanGenerationStore.getState().job?.status).toBe('completed');
    });

    it('später clear(jobId) des alten Jobs löscht keinen neuen Start', async () => {
        mockApi({ ok: true, body: { job_id: 'first' } }, () => { jobs.push(job('first', 'completed', T0 + 100, T0 + 500)); });
        await startPlanGeneration();
        jest.advanceTimersByTime(7000);

        mockApi({ ok: true, body: { job_id: 'second' } }, () => { jobs.push(job('second', 'fetching_data', Date.now() + 100)); });
        await startPlanGeneration();
        usePlanGenerationStore.getState().clear('first'); // verspätet aus plan.tsx
        const s = usePlanGenerationStore.getState();
        expect(s.job?.id).toBe('second');
        expect(s.startedAt).not.toBeNull();
        expect(s.isGenerating).toBe(true);
    });

    it('ohne Start in dieser Sitzung: completed sofort fertig (Rehydrate, keine Wartezeit)', async () => {
        jobs.push(job('running', 'saving', T0 - 60_000));
        await usePlanGenerationStore.getState().subscribe('u1');
        expect(usePlanGenerationStore.getState().isGenerating).toBe(true);
        realtime?.({ new: job('running', 'completed', T0 - 60_000, T0) });
        expect(usePlanGenerationStore.getState().isGenerating).toBe(false);
    });
});

describe('isJobOfCurrentStart', () => {
    it('Toleranz für abweichende Geräteuhr', () => {
        const j = (created: number) => ({ id: 'x', created_at: new Date(created).toISOString() });
        expect(isJobOfCurrentStart(j(T0 - 3_600_000), T0, null)).toBe(false);
        expect(isJobOfCurrentStart(j(T0 - 20_000), T0, null)).toBe(true);
        expect(isJobOfCurrentStart(j(T0 - 3_600_000), null, null)).toBe(true);
        expect(isJobOfCurrentStart(j(T0), T0, 'y')).toBe(false);
        expect(isJobOfCurrentStart({ id: 'x', created_at: null }, T0, null)).toBe(true);
    });
});

describe('hängende Jobs', () => {
    const MIN = 60_000;

    it('zeigt beim App-Start keinen Job, der seit 10 Minuten stillsteht', async () => {
        jobs = [job('alt', 'pending', T0 - 10 * MIN)];
        await usePlanGenerationStore.getState().subscribe('u1');
        const s = usePlanGenerationStore.getState();
        expect(s.isGenerating).toBe(false);
        expect(s.isError).toBe(false);
    });

    it('zeigt einen langen Job weiter, solange er Fortschritt meldet', async () => {
        jobs = [job('lang', 'generating_session', T0 - 30 * MIN, T0 - 1 * MIN)];
        await usePlanGenerationStore.getState().subscribe('u1');
        expect(usePlanGenerationStore.getState().isGenerating).toBe(true);
    });

    it('wird bei offener App nach 10 Minuten zum Fehler und erholt sich, wenn der Plan doch kommt', async () => {
        jobs = [job('neu', 'pending', T0)];
        await usePlanGenerationStore.getState().subscribe('u1');
        jest.advanceTimersByTime(10 * MIN - 1);
        expect(usePlanGenerationStore.getState().isGenerating).toBe(true);
        jest.advanceTimersByTime(1);
        expect(usePlanGenerationStore.getState()).toMatchObject({ isGenerating: false, isError: true });
        realtime!({ new: job('neu', 'completed', T0, T0 + 11 * MIN) });
        expect(usePlanGenerationStore.getState().isError).toBe(false);
    });
});
