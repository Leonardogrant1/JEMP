import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useAuth } from '@/providers/auth-provider';
import { useCurrentUser } from '@/providers/current-user-provider';
import { paywallOpenRef, useSuperwallFunctions } from '@/services/purchases/superwall/useSuperwall';
import { supabase } from '@/services/supabase/client';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { devError } from '@/utils/dev-log';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

// Profil speichern → Paywall → /tutorial. Geteilt zwischen classic- und chat-Onboarding.
// `isFinishingRef` ist die synchrone Variante von `isFinishing` für Re-Entry-Guards.
export function useFinishOnboarding(variant: 'classic' | 'chat') {
    const { t } = useTranslation();
    const [isFinishing, setIsFinishing] = useState(false);
    const inFlightRef = useRef(false);
    const hasNavigatedRef = useRef(false);
    const { openWithPlacement, update } = useSuperwallFunctions();
    const { session } = useAuth();
    const { refreshProfile } = useCurrentUser();
    const onboardingData = useOnboardingStore();

    async function finishOnboarding() {
        // Guard against re-entry: the continue button stays mounted while the
        // paywall is loading, and a second run would persist the reset store.
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        setIsFinishing(true);
        try {
            if (session?.user?.id) {
                const { first_name, last_name, birth_date, gender, sport_id, height_in_cm, weight_in_kg, preferred_workout_days, preferred_session_duration, schedule_notes, timezone } = onboardingData;
                const { error } = await supabase
                    .from('user_profiles')
                    .update({ first_name, last_name, birth_date, gender, sport_id, height_in_cm, weight_in_kg, preferred_workout_days, preferred_session_duration, schedule_notes, timezone, has_onboarded: true })
                    .eq('id', session.user.id);
                if (error) throw error;
            }
            // Gemeinsames Abschluss-Event beider Varianten (A/B-Experiment chat-onboarding)
            trackerManager.track('onboarding_completed', { onboarding_variant: variant });
            const referralCode = onboardingData.referral_code;

            const navigate = async () => {
                if (hasNavigatedRef.current) return;
                hasNavigatedRef.current = true;
                await refreshProfile();
                router.replace('/tutorial');
                onboardingData.reset();
            }
            // Superwall can hang without ever presenting (e.g. config not
            // loaded). Profile is already saved at this point — never strand
            // the user here: if no paywall is on screen after the timeout,
            // continue without it.
            const superwallFlow = (async () => {
                if (referralCode) {
                    await update({ promocode: referralCode });
                }
                await openWithPlacement('onboarding_completed', navigate, undefined, navigate);
            })();
            await Promise.race([
                superwallFlow,
                new Promise<void>((resolve) => setTimeout(resolve, 8000)),
            ]);
            if (!paywallOpenRef.current && !hasNavigatedRef.current) {
                devError('Superwall did not present onboarding_completed paywall, continuing without it');
                await navigate();
            }
        } catch (error: any) {
            console.error('Error finishing onboarding:', error);
            Alert.alert(t('ui.error'), error?.message ?? '');
        } finally {
            inFlightRef.current = false;
            setIsFinishing(false);
        }
    }

    return { finishOnboarding, isFinishing, isFinishingRef: inFlightRef };
}
