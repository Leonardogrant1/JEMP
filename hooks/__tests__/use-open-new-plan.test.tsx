// „Neuen Plan erstellen“ führt immer in den Plan-Chat bzw. startet direkt —
// ohne Weiche und ohne den alten Wizard.
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { useOpenNewPlan } from '@/hooks/use-open-new-plan';

const mockPush = jest.fn();
const mockStart = jest.fn(() => Promise.resolve());
const mockComplete = jest.fn();
let mockProfile: { id: string } | null = { id: 'u1' };

jest.mock('posthog-react-native', () => ({ useFeatureFlag: () => undefined, usePostHog: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('@/lib/plan-settings-complete', () => ({ hasCompletePlanSettings: (...a: unknown[]) => mockComplete(...a) }));
jest.mock('@/lib/start-plan-generation', () => ({ startPlanGeneration: () => mockStart() }));
jest.mock('@/providers/current-user-provider', () => ({ useCurrentUser: () => ({ profile: mockProfile }) }));
jest.mock('@/services/purchases/superwall/useSuperwall', () => ({
    useSuperwallFunctions: () => ({ openWithPlacement: (_p: string, action: () => void) => action() }),
}));
jest.mock('@/stores/injury-gate-store', () => ({ ensureInjuryGate: () => Promise.resolve(true) }));
jest.mock('@/stores/toast-store', () => ({ useToastStore: { getState: () => ({ show: jest.fn() }) } }));

async function open(hasPlan: boolean) {
    let openNewPlan!: ReturnType<typeof useOpenNewPlan>;
    function Probe() { openNewPlan = useOpenNewPlan(); return null; }
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => { tree = TestRenderer.create(<Probe />); });
    await act(async () => { await openNewPlan({ hasPlan }); });
    await act(async () => { tree.unmount(); });
}

describe('useOpenNewPlan', () => {
    const forceBefore = process.env.EXPO_PUBLIC_FORCE_CHAT_PLAN;
    beforeAll(() => { process.env.EXPO_PUBLIC_FORCE_CHAT_PLAN = '0'; });
    afterAll(() => { process.env.EXPO_PUBLIC_FORCE_CHAT_PLAN = forceBefore; });
    beforeEach(() => { mockPush.mockClear(); mockStart.mockClear(); mockProfile = { id: 'u1' }; });

    it('mit Plan und vollständigen Einstellungen → Plan-Chat (returning)', async () => {
        mockComplete.mockResolvedValue(true);
        await open(true);
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/plan-chat', params: { mode: 'returning' } });
    });

    it('unvollständige Einstellungen → Plan-Chat (incomplete)', async () => {
        mockComplete.mockResolvedValue(false);
        await open(true);
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/plan-chat', params: { mode: 'incomplete' } });
    });

    it('ohne Profil → Plan-Chat (incomplete)', async () => {
        mockProfile = null;
        await open(false);
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/plan-chat', params: { mode: 'incomplete' } });
    });

    it('vollständig, noch kein Plan → startet direkt', async () => {
        mockComplete.mockResolvedValue(true);
        await open(false);
        expect(mockStart).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
    });
});
