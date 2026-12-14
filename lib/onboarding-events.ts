import { getSportKind } from '@/constants/sports';
import { tierForScore } from '@/constants/tiers';
import { getInjuryConfirmState } from '@/components/onboarding/steps/injuries-confirm-step';
import { confirmInjuryConstraints, type ConfirmedChoice } from '@/lib/injury-constraints';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { getATTStatus } from '@/utils/get-att-status';
import * as Notifications from 'expo-notifications';

export type OnboardingVariant = 'chat' | 'classic' | 'plan_chat';

/** Herkunft der Verletzungs-Constraints: Plan-Chat = manuell, beide Onboardings = onboarding. */
export function injuryOriginFor(variant: OnboardingVariant): 'onboarding' | 'manual' {
    return variant === 'plan_chat' ? 'manual' : 'onboarding';
}

export type InjuryConfirmInput = {
    choices: ConfirmedChoice[];
    note: string | null;
    extractionFailed: boolean;
};

// Gemeinsame Tracking-Events der beiden Onboardings (classic + chat) —
// Namen und Properties identisch, `onboarding_variant` unterscheidet sie
export const onboardingEvents = {
    async trackingPermission(variant: OnboardingVariant): Promise<void> {
        const status = await getATTStatus();
        const attStatus = status === 'granted' ? 'authorized' : 'declined';
        trackerManager.track('tracking_permission', {
            status: attStatus,
            onboarding_variant: variant,
            $set: { att_status: attStatus },
        });
    },

    // System-Prompt für Push-Mitteilungen — nur aufrufen, wenn der User
    // „Erlauben“ getippt hat (die iOS-Abfrage gibt es nur einmal)
    async notificationPermission(variant: OnboardingVariant): Promise<void> {
        const result = await Notifications.requestPermissionsAsync();
        const status = result.granted ? 'granted' : 'denied';
        trackerManager.track('notification_permission', {
            status,
            onboarding_variant: variant,
            $set: { notification_status: status },
        });
    },

    // Alter + Altersgruppe als PostHog-Person-Property — feuert genau
    // einmal beim Weiterklicken statt bei jedem Wheel-Tick
    ageSelected(variant: OnboardingVariant): void {
        const birthDate = useOnboardingStore.getState().birth_date;
        if (!birthDate) return;
        const birth = new Date(birthDate);
        const now = new Date();
        let age = now.getFullYear() - birth.getFullYear();
        if (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate())) age--;
        const ageGroup = age < 18 ? '<18'
            : age <= 24 ? '18-24'
                : age <= 30 ? '25-30'
                    : age <= 50 ? '31-50'
                        : '50+';
        trackerManager.track('onboarding_age_selected', {
            age,
            age_group: ageGroup,
            onboarding_variant: variant,
            $set: { age, age_group: ageGroup },
        });
    },

    // Sport als PostHog-Person-Property — Auswertungen nach Sportart
    sportSelected(variant: OnboardingVariant): void {
        const sportSlug = useOnboardingStore.getState().sport_slug;
        if (!sportSlug) return;
        trackerManager.track('onboarding_sport_selected', {
            sport: sportSlug,
            sport_kind: getSportKind(sportSlug),
            onboarding_variant: variant,
            $set: { sport: sportSlug, sport_kind: getSportKind(sportSlug) },
        });
    },

    // Ein Event pro Kategorie — PostHog-Breakdown „category" zeigt,
    // wo sich die User im Schnitt einschätzen
    categoryLevelsSelected(variant: OnboardingVariant): void {
        for (const level of useOnboardingStore.getState().categoryLevels) {
            if (!level.slug) continue;
            trackerManager.track('onboarding_category_level_selected', {
                category: level.slug,
                level_score: level.score,
                tier: tierForScore(level.score).slug,
                onboarding_variant: variant,
                $set: { [`level_${level.slug}`]: level.score },
            });
        }
    },

    // Ein Event pro Environment — PostHog-Breakdown „environment" zeigt,
    // wo die Mehrheit trainiert
    environmentsSelected(variant: OnboardingVariant): void {
        const slugs = useOnboardingStore.getState().environmentSlugs;
        for (const slug of slugs) {
            trackerManager.track('onboarding_environment_selected', {
                environment: slug,
                environment_count: slugs.length,
                onboarding_variant: variant,
                $set: { environments: slugs },
            });
        }
    },

    // Classic liest den modulweiten State des InjuriesConfirmStep; der Chat
    // übergibt seine eigenen Inline-Choices
    async confirmInjuries(
        variant: OnboardingVariant,
        state: InjuryConfirmInput = getInjuryConfirmState(),
    ): Promise<void> {
        const { choices, note, extractionFailed } = state;
        // Extraktion fehlgeschlagen → nichts zu bestätigen, markExtractionFailed
        // lief bereits im Step selbst — Onboarding blockiert trotzdem nicht
        if (extractionFailed) return;
        try {
            await confirmInjuryConstraints(choices, note, injuryOriginFor(variant));
        } catch (error) {
            console.error('InjuriesConfirmStep preContinue: confirmInjuryConstraints failed', error);
            return;
        }
        trackerManager.track('injury_confirm_completed', {
            blocked: choices.filter((c) => c.mode === 'block').length,
            light_only: choices.filter((c) => c.mode === 'light_only').length,
            dismissed: choices.filter((c) => c.mode === 'ok').length,
            onboarding_variant: variant,
        });
    },
};
