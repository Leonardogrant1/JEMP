import { bindToVisit, commitOnce, createAnswerClaim } from '@/lib/chat-onboarding/visit-guard';

describe('bindToVisit', () => {
    it('runs while the visit is current', () => {
        let current = 3;
        const fn = jest.fn((x: number) => x * 2);
        const bound = bindToVisit(3, () => current, fn, -1);
        expect(bound(4)).toBe(8);
        expect(fn).toHaveBeenCalledTimes(1);
    });

    it('stale visit (timer after navigation, double tap) is a no-op', () => {
        let current = 3;
        const next = jest.fn();
        // nextStep, gerendert für Besuch 3 (z. B. ReferralCodeStep-Timer)
        const nextStep = bindToVisit(3, () => current, next, undefined);
        nextStep();          // erster Tipp → schaltet weiter
        current = 4;         // Engine ist auf dem nächsten Screen
        nextStep();          // verspäteter Timer / zweiter Tipp
        expect(next).toHaveBeenCalledTimes(1);
    });

    it('returns the fallback when stale', async () => {
        const say = bindToVisit(1, () => 2, async () => true, Promise.resolve(false));
        await expect(say()).resolves.toBe(false);
    });
});

describe('commitOnce (answer claim)', () => {
    it('double tap: writes and events run once per visit', () => {
        const claim = createAnswerClaim();
        const write = jest.fn();
        const track = jest.fn();
        const tap = () => commitOnce(claim, 5, () => { write(); track(); });
        expect(tap()).toBe(true);
        expect(tap()).toBe(false);
        expect(write).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledTimes(1);
    });

    it('claims before running — a re-entrant tap from inside fn is refused', () => {
        const claim = createAnswerClaim();
        const inner = jest.fn();
        commitOnce(claim, 1, () => { commitOnce(claim, 1, inner); });
        expect(inner).not.toHaveBeenCalled();
    });

    it('a new visit (next node or Back to the same node) can answer again', () => {
        const claim = createAnswerClaim();
        const fn = jest.fn();
        commitOnce(claim, 1, fn);
        commitOnce(claim, 2, fn);
        commitOnce(claim, 2, fn);
        expect(fn).toHaveBeenCalledTimes(2);
    });

    it('async fn: claim holds while the work is pending', async () => {
        const claim = createAnswerClaim();
        const answer = jest.fn();
        let release!: () => void;
        const gate = new Promise<void>((r) => { release = r; });
        const submit = () => commitOnce(claim, 3, async () => { await gate; answer(); });
        expect(submit()).toBe(true);
        expect(submit()).toBe(false);
        release();
        await gate;
        await Promise.resolve();
        expect(answer).toHaveBeenCalledTimes(1);
    });
});
