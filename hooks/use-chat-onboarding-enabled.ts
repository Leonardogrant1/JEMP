import { type FlagState } from '@/lib/chat-onboarding/flag-state';
import { useFrozenExperimentFlag } from '@/hooks/use-frozen-flag';

// Weiche Chat-Onboarding vs. klassisch (PostHog-Experiment-Flag `onboarding-chat-ab`).
// Läuft als A/B-Experiment (control = klassisch, test = Chat): Flags werden nach
// dem Login frisch geladen, dann eingefroren; ohne Wert nach 3 s → klassisch.
export function useChatOnboardingEnabled(): FlagState {
    // Dev-Client zeigt immer das Chat-Onboarding (Leonardo 14.12.); mit
    // EXPO_PUBLIC_FORCE_CHAT_ONBOARDING=0 lässt sich im Dev das klassische erzwingen.
    // In Release-Bundles ist __DEV__ false → dort entscheidet nur der PostHog-Flag.
    const forced = __DEV__ && process.env.EXPO_PUBLIC_FORCE_CHAT_ONBOARDING !== '0';
    return useFrozenExperimentFlag('onboarding-chat-ab', forced);
}
