import { type FlagState } from '@/lib/chat-onboarding/flag-state';
import { useFrozenFlag } from '@/hooks/use-frozen-flag';

// Weiche Chat-Onboarding vs. klassisch (PostHog-Flag `chat-onboarding`).
// Der Wert wird pro Mount eingefroren: der erste definierte Flag-Wert gewinnt
// und ändert sich danach nicht mehr; ohne Wert nach 1500 ms → false.
export function useChatOnboardingEnabled(): FlagState {
    // Dev-Client zeigt immer das Chat-Onboarding (Leonardo 14.12.); mit
    // EXPO_PUBLIC_FORCE_CHAT_ONBOARDING=0 lässt sich im Dev das klassische erzwingen.
    // In Release-Bundles ist __DEV__ false → dort entscheidet nur der PostHog-Flag.
    const forced = __DEV__ && process.env.EXPO_PUBLIC_FORCE_CHAT_ONBOARDING !== '0';
    return useFrozenFlag('chat-onboarding', forced);
}
