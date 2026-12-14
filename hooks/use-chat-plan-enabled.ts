import { type FlagState } from '@/lib/chat-onboarding/flag-state';
import { useFrozenFlag } from '@/hooks/use-frozen-flag';

// Weiche Plan-Chat vs. klassischer Wizard (PostHog-Flag `chat-plan-wizard`).
// Gleiche Einfrier-/Timeout-Logik wie das Chat-Onboarding. Dev-Client zeigt
// immer den Chat; mit EXPO_PUBLIC_FORCE_CHAT_PLAN=0 erzwingt man den alten Weg.
export function useChatPlanEnabled(): FlagState {
    const forced = __DEV__ && process.env.EXPO_PUBLIC_FORCE_CHAT_PLAN !== '0';
    return useFrozenFlag('chat-plan-wizard', forced);
}
