import { injuryOriginFor } from '@/lib/onboarding-events';

jest.mock('@/i18n', () => ({ __esModule: true, default: { language: 'de' } }));
jest.mock('@/services/supabase/client', () => ({ supabase: {} }));
// onboarding-events zieht Tracker und Berechtigungen nach — für die reine Funktion irrelevant
jest.mock('@/lib/tracking/tracker-manager', () => ({ trackerManager: { track: jest.fn() } }));
jest.mock('@/lib/injury-constraints', () => ({ confirmInjuryConstraints: jest.fn() }));
jest.mock('@/utils/get-att-status', () => ({ getATTStatus: jest.fn() }));
jest.mock('expo-notifications', () => ({}));

describe('injuryOriginFor', () => {
    it('plan_chat → manual, Onboarding → onboarding', () => {
        expect(injuryOriginFor('plan_chat')).toBe('manual');
        expect(injuryOriginFor('chat')).toBe('onboarding');
    });
});
