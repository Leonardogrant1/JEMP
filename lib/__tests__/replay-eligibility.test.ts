import { computeReplayEligibility, isPaidEntitlement } from '../replay-eligibility';

const NOW = new Date('2026-11-05T12:00:00Z');

describe('computeReplayEligibility', () => {
    it('Erstinstallation ohne Daten ist eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: null, userCreatedAt: null, now: NOW })).toBe(true);
    });
    it('bezahltes Abo ist nicht eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: true, userCreatedAt: '2026-11-01T00:00:00Z', now: NOW })).toBe(false);
    });
    it('User juenger als 30 Tage ohne Abo ist eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: '2026-10-07T12:00:00Z', now: NOW })).toBe(true);
    });
    it('User aelter als 30 Tage ist nicht eligible', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: '2026-10-05T11:00:00Z', now: NOW })).toBe(false);
    });
    it('ungueltiges created_at ist eligible (fail-open)', () => {
        expect(computeReplayEligibility({ hasPaidEntitlement: false, userCreatedAt: 'kaputt', now: NOW })).toBe(true);
    });
});

describe('isPaidEntitlement', () => {
    it('TRIAL zaehlt nicht als bezahlt', () => expect(isPaidEntitlement(true, 'TRIAL')).toBe(false));
    it('aktives NORMAL-Entitlement zaehlt als bezahlt', () => expect(isPaidEntitlement(true, 'NORMAL')).toBe(true));
    it('kein aktives Entitlement zaehlt nicht als bezahlt', () => expect(isPaidEntitlement(false, undefined)).toBe(false));
});
