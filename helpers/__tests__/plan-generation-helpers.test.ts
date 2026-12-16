import {
    generationHoldRemaining,
    generationStepMode,
    generationViewState,
    MIN_GENERATION_VIEW_MS,
    summarizePlanRows,
    type PlanSummaryRow,
} from '../plan-generation-helpers';

describe('generationViewState — Zeitsteuerung der Schritte', () => {
    const startedAt = 1_000_000;
    const at = (ms: number) => startedAt + ms;

    it('v3 fertig nach 0,8 s: Schritte im Takt, letzter erst bei completed, Ansicht hält 7 s', () => {
        expect(generationViewState({ status: 'completed', startedAt, now: at(800) })).toEqual({ doneSteps: 0, finished: false });
        expect(generationViewState({ status: 'completed', startedAt, now: at(1600) })).toEqual({ doneSteps: 1, finished: false });
        expect(generationViewState({ status: 'completed', startedAt, now: at(4600) })).toEqual({ doneSteps: 3, finished: false });
        expect(generationViewState({ status: 'completed', startedAt, now: at(6000) })).toEqual({ doneSteps: 4, finished: false });
        expect(generationViewState({ status: 'completed', startedAt, now: at(6999) }).finished).toBe(false);
        expect(generationViewState({ status: 'completed', startedAt, now: at(MIN_GENERATION_VIEW_MS) })).toEqual({ doneSteps: 4, finished: true });
    });

    it('letzter Schritt wird ohne completed nie abgehakt, auch nach langer Zeit', () => {
        expect(generationViewState({ status: 'saving', startedAt, now: at(60_000) })).toEqual({ doneSteps: 3, finished: false });
    });

    it('langer Job (v2): echter Status bremst den Takt', () => {
        expect(generationViewState({ status: 'fetching_data', startedAt, now: at(5000) }).doneSteps).toBe(0);
        expect(generationViewState({ status: 'generating_session', startedAt, now: at(20_000) }).doneSteps).toBe(2);
        // completed nach 40 s: sofort alles abgehakt und fertig
        expect(generationViewState({ status: 'completed', startedAt, now: at(40_000) })).toEqual({ doneSteps: 4, finished: true });
    });

    it('Takt bremst einen schnellen echten Status', () => {
        expect(generationViewState({ status: 'saving', startedAt, now: at(1000) }).doneSteps).toBe(0);
    });

    it('error: nie fertig, Stand bleibt beim Takt (✕ am aktiven Schritt)', () => {
        expect(generationViewState({ status: 'error', startedAt, now: at(3200) })).toEqual({ doneSteps: 2, finished: false });
        expect(generationViewState({ status: 'error', startedAt, now: at(60_000) }).doneSteps).toBe(3);
    });

    it('Wiedereintritt ohne Start in dieser Sitzung: keine Wartezeit, echter Status', () => {
        expect(generationViewState({ status: 'completed', startedAt: null, now: at(100) })).toEqual({ doneSteps: 4, finished: true });
        expect(generationViewState({ status: 'planning_week', startedAt: null, now: at(100) })).toEqual({ doneSteps: 1, finished: false });
        expect(generationViewState({ status: 'error', startedAt: null, now: at(100) })).toEqual({ doneSteps: 0, finished: false });
        expect(generationViewState({ status: null, startedAt: null, now: at(100) })).toEqual({ doneSteps: 0, finished: false });
    });

    it('generationHoldRemaining: Restzeit bis zur Mindestdauer', () => {
        expect(generationHoldRemaining(startedAt, at(800))).toBe(6200);
        expect(generationHoldRemaining(startedAt, at(9000))).toBe(0);
        expect(generationHoldRemaining(null, at(800))).toBe(0);
    });
});

describe('summarizePlanRows — Zählung über Vorlagen-Zeilen', () => {
    const row = (week_index: number, exercise_id: string, block_slug: string | null = 'plyo'): PlanSummaryRow =>
        ({ week_index, exercise_id, block_slug });

    it('n = unterschiedliche Übungen in Woche 1, m = Woche-3-Übungen ohne Woche 1', () => {
        const rows = [
            row(1, 'a'), row(1, 'b'), row(1, 'a'), // a doppelt (zwei Tage)
            row(1, 'c', 'warmup'),
            row(2, 'x'), // Woche 2 zählt nicht
            row(3, 'a'), row(3, 'd'), row(3, 'e'), row(3, 'd'),
            row(4, 'f'), // Woche 4 zählt nicht
        ];
        const s = summarizePlanRows(rows);
        expect(s.weekOneCount).toBe(3);
        expect(s.newInWeekThreeCount).toBe(2);
    });

    it('week_index null zählt als Woche 1 (Altdaten)', () => {
        expect(summarizePlanRows([{ week_index: null, exercise_id: 'a', block_slug: 'core' }]).weekOneCount).toBe(1);
    });

    it('Schwerpunkte: bis zu zwei häufigste Trainingsblöcke aus Woche 1, ohne Rahmen-Blöcke', () => {
        const rows = [
            row(1, 'w1', 'warmup'), row(1, 'w2', 'warmup'), row(1, 'w3', 'warmup'), row(1, 'w4', 'warmup'),
            row(1, 'c1', 'cooldown'), row(1, 'm1', 'mobility'), row(1, 'm2', 'mobility'),
            row(1, 'p1', 'plyo'), row(1, 'p2', 'plyo'),
            row(1, 'l1', 'lower_strength'), row(1, 'l2', 'lower_strength'), row(1, 'l3', 'lower_strength'),
            row(1, 'k1', 'core'),
            row(3, 'z1', 'core'), row(3, 'z2', 'core'), row(3, 'z3', 'core'), // Woche 3 zählt nicht
        ];
        expect(summarizePlanRows(rows).focusBlocks).toEqual(['lower_strength', 'plyo']);
    });

    it('leere Zeilen: alles 0, keine Schwerpunkte', () => {
        expect(summarizePlanRows([])).toEqual({ weekOneCount: 0, newInWeekThreeCount: 0, focusBlocks: [] });
    });
});

describe('generationStepMode — Abgrenzung v2/v3', () => {
    const summary = { weekOneCount: 18, newInWeekThreeCount: 9, focusBlocks: ['plyo'] };

    it('v3-Plan mit Daten → echte Zahlen', () => {
        expect(generationStepMode({ profileVersion: 'v3', planLoaded: true, planVersion: 'v3', summary })).toBe('v3');
    });

    it('v3-Profil vor completed → Platzhalter', () => {
        expect(generationStepMode({ profileVersion: 'v3', planLoaded: false, planVersion: undefined, summary: undefined })).toBe('v3_pending');
    });

    it('v2-Profil und v2-Plan → bisherige Phasen-Texte', () => {
        expect(generationStepMode({ profileVersion: 'v2', planLoaded: false, planVersion: undefined, summary: undefined })).toBe('legacy');
        expect(generationStepMode({ profileVersion: 'v2', planLoaded: true, planVersion: 'v2', summary: null })).toBe('legacy');
        expect(generationStepMode({ profileVersion: undefined, planLoaded: false, planVersion: undefined, summary: undefined })).toBe('legacy');
    });

    it('v3-Profil, aber Plan kein v3 / Lesefehler / leer → Rückfall auf Phasen-Texte', () => {
        expect(generationStepMode({ profileVersion: 'v3', planLoaded: true, planVersion: 'v2', summary: null })).toBe('legacy');
        expect(generationStepMode({ profileVersion: 'v3', planLoaded: true, planVersion: undefined, summary: undefined })).toBe('legacy');
        expect(generationStepMode({ profileVersion: 'v3', planLoaded: true, planVersion: 'v3', summary: { ...summary, weekOneCount: 0 } })).toBe('legacy');
    });

    it('v3-Plan zählt auch, wenn das Profil (noch) v2 sagt', () => {
        expect(generationStepMode({ profileVersion: 'v2', planLoaded: true, planVersion: 'v3', summary })).toBe('v3');
    });
});
