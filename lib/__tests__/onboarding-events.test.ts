import { onboardingEvents } from '@/lib/onboarding-events';
import { getInjuryConfirmState } from '@/components/onboarding/steps/injuries-confirm-step';
import { confirmInjuryConstraints } from '@/lib/injury-constraints';
import { getATTStatus } from '@/utils/get-att-status';
import * as Notifications from 'expo-notifications';
import { useOnboardingStore } from '@/stores/onboarding-store';

const mockTrack = jest.fn();
jest.mock('@/lib/tracking/tracker-manager', () => ({ trackerManager: { track: (...a: unknown[]) => mockTrack(...a) } }));
jest.mock('@/components/onboarding/steps/injuries-confirm-step', () => ({ getInjuryConfirmState: jest.fn() }));
jest.mock('@/lib/injury-constraints', () => ({ confirmInjuryConstraints: jest.fn() }));
jest.mock('@/utils/get-att-status', () => ({ getATTStatus: jest.fn() }));
jest.mock('expo-notifications', () => ({ requestPermissionsAsync: jest.fn() }));

describe('onboardingEvents', () => {
    beforeEach(() => mockTrack.mockClear());

    it('ageSelected tracks age, group, variant and unchanged $set', () => {
        const year = new Date().getFullYear() - 40;
        useOnboardingStore.setState({ birth_date: `${year}-01-01` } as never);
        onboardingEvents.ageSelected('chat');
        expect(mockTrack).toHaveBeenCalledTimes(1);
        const [name, props] = mockTrack.mock.calls[0];
        expect(name).toBe('onboarding_age_selected');
        expect(props.age_group).toBe('31-50');
        expect(props.onboarding_variant).toBe('chat');
        expect(props.$set).toEqual({ age: props.age, age_group: '31-50' });
    });

    it.each(['classic', 'chat'] as const)('trackingPermission carries onboarding_variant %s, rest unchanged', async (variant) => {
        (getATTStatus as jest.Mock).mockResolvedValue('granted');
        await onboardingEvents.trackingPermission(variant);
        expect(mockTrack).toHaveBeenCalledWith('tracking_permission', {
            status: 'authorized',
            onboarding_variant: variant,
            $set: { att_status: 'authorized' },
        });
    });

    it.each([
        [true, 'granted'],
        [false, 'denied'],
    ] as const)('notificationPermission (granted=%s) tracks %s with variant and $set', async (granted, status) => {
        (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValue({ granted });
        await onboardingEvents.notificationPermission('chat');
        expect(Notifications.requestPermissionsAsync).toHaveBeenCalled();
        expect(mockTrack).toHaveBeenCalledWith('notification_permission', {
            status,
            onboarding_variant: 'chat',
            $set: { notification_status: status },
        });
    });

    it('ageSelected tracks nothing without birth date', () => {
        useOnboardingStore.setState({ birth_date: null } as never);
        onboardingEvents.ageSelected('classic');
        expect(mockTrack).not.toHaveBeenCalled();
    });

    describe('confirmInjuries', () => {
        const choice = { tag_slug: 'knee_flexion_deep', mode: 'block' } as never;
        beforeEach(() => {
            (confirmInjuryConstraints as jest.Mock).mockReset().mockResolvedValue(undefined);
            (getInjuryConfirmState as jest.Mock).mockReset();
        });

        it('classic reads the step state (unchanged)', async () => {
            (getInjuryConfirmState as jest.Mock).mockReturnValue({ choices: [choice], note: 'Knie', extractionFailed: false });
            await onboardingEvents.confirmInjuries('classic');
            expect(confirmInjuryConstraints).toHaveBeenCalledWith([choice], 'Knie', 'onboarding');
            const [name, props] = mockTrack.mock.calls[0];
            expect(name).toBe('injury_confirm_completed');
            expect(props).toEqual({ blocked: 1, light_only: 0, dismissed: 0, onboarding_variant: 'classic' });
        });

        it('chat passes its own choices and skips the step state', async () => {
            await onboardingEvents.confirmInjuries('chat', { choices: [choice], note: 'Schulter', extractionFailed: false });
            expect(getInjuryConfirmState).not.toHaveBeenCalled();
            expect(confirmInjuryConstraints).toHaveBeenCalledWith([choice], 'Schulter', 'onboarding');
            expect(mockTrack.mock.calls[0][1].onboarding_variant).toBe('chat');
        });

        it('failed extraction confirms nothing', async () => {
            await onboardingEvents.confirmInjuries('chat', { choices: [], note: 'x', extractionFailed: true });
            expect(confirmInjuryConstraints).not.toHaveBeenCalled();
            expect(mockTrack).not.toHaveBeenCalled();
        });
    });
});
