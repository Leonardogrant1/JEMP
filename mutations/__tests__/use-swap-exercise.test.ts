// „Für alle tauschen" (Final-Review I2): v2 läuft exakt wie vorher über die
// Vorlagen-Zeile, v3 über fn_unit_swap_targets mit Dosierung je Woche.
type Call = { table: string; ops: Array<[string, unknown[]]> };
const calls: Call[] = [];
const mockRpcCalls: Array<[string, unknown]> = [];
let generatorVersion: string | null = 'v2';
let mockUnitTargets: unknown[] = [];

function respond(call: Call): { data: unknown; error: null; count?: number } {
    const op = (name: string) => call.ops.find(([m]) => m === name);
    if (call.table === 'workout_session_performed_sets') {
        if (op('in')) return { data: [{ workout_session_block_exercise_id: 'v2-sib-locked' }], error: null };
        return { data: null, error: null, count: 0 };
    }
    if (call.table === 'workout_sessions') return { data: { workout_plans: { generator_version: generatorVersion } }, error: null };
    if (call.table === 'workout_session_block_exercises' && op('select')) {
        return { data: [{ id: 'v2-sib' }, { id: 'v2-sib-locked' }], error: null };
    }
    return { data: null, error: null };
}

function mockBuilder(table: string) {
    const call: Call = { table, ops: [] };
    calls.push(call);
    const b: any = {};
    for (const m of ['select', 'eq', 'gte', 'in', 'neq', 'update']) {
        b[m] = (...args: unknown[]) => { call.ops.push([m, args]); return b; };
    }
    b.maybeSingle = () => { call.ops.push(['maybeSingle', []]); return Promise.resolve(respond(call)); };
    b.then = (res: any, rej: any) => Promise.resolve(respond(call)).then(res, rej);
    return b;
}

jest.mock('@/services/supabase/client', () => ({
    supabase: {
        from: (table: string) => mockBuilder(table),
        rpc: (name: string, args: unknown) => { mockRpcCalls.push([name, args]); return Promise.resolve({ data: mockUnitTargets, error: null }); },
    },
}));
jest.mock('@/queries/use-invalidate', () => ({ useInvalidate: () => ({}) }));

import { swapExercise } from '@/mutations/use-swap-exercise';

const prescription = {
    target_sets: 4, target_reps_min: 6, target_reps_max: 8, target_duration_seconds: null, target_distance_meters: null,
    target_rest_seconds: 120, target_load_type: 'rpe', target_load_value: 7, is_amrap: false, target_rounds: null,
};
const input = {
    sessionId: 's1', blockExerciseId: 'src', planBlockExerciseId: 'tpl-row', scheduledAt: '2026-12-21T00:00:00Z',
    currentExerciseId: 'old', scope: 'this_and_future' as const,
    alternative: { exercise: { id: 'new', slug: 'new', name: 'New', thumbnail_storage_path: null, equipment: [] }, prescription },
};
const updates = () => calls
    .filter((c) => c.table === 'workout_session_block_exercises' && c.ops.some(([m]) => m === 'update'))
    .map((c) => {
        const patch = c.ops.find(([m]) => m === 'update')![1][0] as Record<string, unknown>;
        const where = c.ops.find(([m]) => m === 'eq' || m === 'in')!;
        return { ids: where[0] === 'eq' ? [where[1][1]] : where[1][1], sets: patch.target_sets, amrap: patch.is_amrap, exercise: patch.exercise_id };
    });

beforeEach(() => { calls.length = 0; mockRpcCalls.length = 0; mockUnitTargets = []; });

describe('swapExercise this_and_future', () => {
    it('v2: Geschwister über die Vorlagen-Zeile, ein Update mit derselben Vorgabe, kein RPC', async () => {
        generatorVersion = 'v2';
        const res = await swapExercise(input);
        expect(res).toEqual({ skipped: 1 });
        expect(mockRpcCalls).toEqual([]);
        const sib = calls.find((c) => c.table === 'workout_session_block_exercises' && c.ops.some(([m]) => m === 'select'))!;
        expect(sib.ops).toContainEqual(['eq', ['workout_plan_session_block_exercise_id', 'tpl-row']]);
        expect(updates()).toEqual([{ ids: ['src', 'v2-sib'], sets: 4, amrap: false, exercise: 'new' }]);
    });

    it('v3: Ziele aus fn_unit_swap_targets, Dosierung je Woche, geloggte übersprungen', async () => {
        generatorVersion = 'v3';
        const row = { has_logged_sets: false, target_reps_min: 6, target_reps_max: 8, target_duration_seconds: null,
            target_distance_meters: null, target_rest_seconds: 120, target_load_type: 'kg', target_load_value: 80, target_rounds: null, is_amrap: false };
        mockUnitTargets = [
            { ...row, id: 'w2', week_index: 2, target_sets: 4 },
            { ...row, id: 'w3', week_index: 3, target_sets: 4 },
            { ...row, id: 'w4', week_index: 4, target_sets: 3 },
            { ...row, id: 'w4-logged', week_index: 4, target_sets: 3, has_logged_sets: true },
        ];
        const res = await swapExercise({ ...input, alternative: { ...input.alternative, prescription: { ...prescription, is_amrap: true } } });
        expect(res).toEqual({ skipped: 1 });
        expect(mockRpcCalls).toEqual([['fn_unit_swap_targets', { p_block_exercise_id: 'src' }]]);
        expect(updates()).toEqual([
            { ids: ['src'], sets: 4, amrap: true, exercise: 'new' },
            { ids: ['w2', 'w3'], sets: 4, amrap: true, exercise: 'new' },
            { ids: ['w4'], sets: 3, amrap: false, exercise: 'new' },
        ]);
    });

    it('this_session: nur die eigene Zeile, ohne Plan-Abfrage', async () => {
        generatorVersion = 'v3';
        await swapExercise({ ...input, scope: 'this_session' });
        expect(mockRpcCalls).toEqual([]);
        expect(calls.some((c) => c.table === 'workout_sessions')).toBe(false);
        expect(updates()).toEqual([{ ids: ['src'], sets: 4, amrap: false, exercise: 'new' }]);
    });
});
