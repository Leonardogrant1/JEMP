import { createFinishGuard } from '@/lib/plan-chat/finish-guard';
import { runPlanFinish, type PlanFinishSteps } from '@/lib/plan-chat/finish-plan';

function steps(gatePasses = true) {
    const calls: string[] = [];
    const s: PlanFinishSteps = {
        save: jest.fn(async () => { calls.push('save'); }),
        confirmInjuries: jest.fn(async () => { calls.push('confirm'); }),
        gate: jest.fn(async () => { calls.push('gate'); return gatePasses; }),
        complete: jest.fn(async () => { calls.push('complete'); }),
        onGatePassed: jest.fn(),
    };
    return { s, calls };
}

const choices = [{ tag_slug: 'knee_flexion_loaded', mode: 'block' as const, acute: false }];

describe('runPlanFinish', () => {
    it('Einstellungen behalten: kein Speichern, keine Bestätigung, kein Gate — nur generieren', async () => {
        const { s, calls } = steps();
        await expect(runPlanFinish({ keepSettings: true, pendingInjuryConfirm: null, injuriesConfirmed: false }, s)).resolves.toBe('done');
        expect(calls).toEqual(['complete']);
    });

    it('anpassen mit bestätigten Verletzungen: speichern → bestätigen → Gate → generieren', async () => {
        const { s, calls } = steps();
        const pending = { choices, note: 'Knie' };
        await expect(runPlanFinish({ keepSettings: false, pendingInjuryConfirm: pending, injuriesConfirmed: true }, s)).resolves.toBe('done');
        expect(calls).toEqual(['save', 'confirm', 'gate', 'complete']);
        expect(s.confirmInjuries).toHaveBeenCalledWith(choices, 'Knie');
        // Erst pending speichern, die Bestätigung setzt danach confirmed
        expect(s.save).toHaveBeenCalledWith(false);
        expect(s.gate).toHaveBeenCalledWith(s.onGatePassed);
    });

    it('anpassen ohne Bestätigung: keine Constraints schreiben', async () => {
        const { s, calls } = steps();
        await runPlanFinish({ keepSettings: false, pendingInjuryConfirm: null, injuriesConfirmed: false }, s);
        expect(calls).toEqual(['save', 'gate', 'complete']);
        expect(s.save).toHaveBeenCalledWith(false);
    });

    it('incomplete (keepSettings null) speichert ebenfalls', async () => {
        const { s, calls } = steps();
        await runPlanFinish({ keepSettings: null, pendingInjuryConfirm: null, injuriesConfirmed: false }, s);
        expect(calls).toEqual(['save', 'gate', 'complete']);
    });

    it('Gate blockiert → gated, keine Generierung', async () => {
        const { s, calls } = steps(false);
        await expect(runPlanFinish({ keepSettings: false, pendingInjuryConfirm: null, injuriesConfirmed: false }, s)).resolves.toBe('gated');
        expect(calls).toEqual(['save', 'gate']);
    });

    it('Bestätigung schlägt fehl → Fehler, kein Gate, keine Generierung; Wiederholen läuft komplett neu', async () => {
        const { s, calls } = steps();
        (s.confirmInjuries as jest.Mock).mockRejectedValueOnce(new Error('rls'));
        const local = { keepSettings: false, pendingInjuryConfirm: { choices, note: 'Knie' }, injuriesConfirmed: true };
        const guard = createFinishGuard();
        await expect(guard.run(async () => { await runPlanFinish(local, s); })).rejects.toThrow('rls');
        // Der abgelehnte Aufruf schreibt nichts in calls
        expect(calls).toEqual(['save']);
        expect(s.confirmInjuries).toHaveBeenCalledTimes(1);
        await expect(guard.run(async () => { await runPlanFinish(local, s); })).resolves.toBe(true);
        expect(calls).toEqual(['save', 'save', 'confirm', 'gate', 'complete']);
        expect(s.confirmInjuries).toHaveBeenCalledTimes(2);
    });
});

describe('createFinishGuard.release', () => {
    it('gibt nach erfolgreichem Lauf wieder frei (Gate blockiert)', async () => {
        const guard = createFinishGuard();
        await guard.run(async () => {});
        guard.release();
        await expect(guard.run(async () => {})).resolves.toBe(true);
    });
});
