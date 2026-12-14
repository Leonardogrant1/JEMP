import { injuryOriginFor } from '@/lib/onboarding-events';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
// onboarding-events zieht Tracker, Injury-Step und Berechtigungen nach — für die reine Funktion irrelevant
jest.mock('@/lib/tracking/tracker-manager', () => ({ trackerManager: { track: jest.fn() } }));
jest.mock('@/components/onboarding/steps/injuries-confirm-step', () => ({ getInjuryConfirmState: jest.fn() }));
jest.mock('@/lib/injury-constraints', () => ({ confirmInjuryConstraints: jest.fn() }));
jest.mock('@/utils/get-att-status', () => ({ getATTStatus: jest.fn() }));
jest.mock('expo-notifications', () => ({}));

describe('injuryOriginFor', () => {
    it('plan_chat → manual, Onboardings → onboarding', () => {
        expect(injuryOriginFor('plan_chat')).toBe('manual');
        expect(injuryOriginFor('chat')).toBe('onboarding');
        expect(injuryOriginFor('classic')).toBe('onboarding');
    });
});
