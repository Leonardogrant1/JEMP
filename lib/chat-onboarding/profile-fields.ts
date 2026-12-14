// Profilfelder, die nur der Chat schreibt (Migration 20261213120100). Der
// klassische Flow darf nicht davon abhängen, dass die Spalten existieren.
import type { OnboardingState } from '@/stores/onboarding-store';

export const CHAT_ONLY_PROFILE_FIELDS = [
    'season_phase',
    'competition_date',
    'training_experience',
    'sport_free_text',
] as const;

type ChatOnlyField = (typeof CHAT_ONLY_PROFILE_FIELDS)[number];

/** Nur gesetzte Chat-Felder — klassisch (alle null) ergibt {} und damit exakt die alten Spalten. */
export function chatOnlyProfileFields(
    s: Pick<OnboardingState, ChatOnlyField>,
): Partial<Pick<OnboardingState, ChatOnlyField>> {
    const out: Partial<Pick<OnboardingState, ChatOnlyField>> = {};
    for (const key of CHAT_ONLY_PROFILE_FIELDS) {
        const value = s[key];
        if (value != null) (out as Record<string, unknown>)[key] = value;
    }
    return out;
}
