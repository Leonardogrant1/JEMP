import { OnboardingProgressWrapper } from '@/components/onboarding/onboarding-progress-wrapper';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { onboardingEvents } from '@/lib/onboarding-events';
import { AttributionStep } from '@/components/onboarding/steps/attribution-step';
import { BirthdayStep } from '@/components/onboarding/steps/birthday-step';
import { BodyStep } from '@/components/onboarding/steps/body-step';
import { PillarStepperStep } from '@/components/onboarding/steps/pillar-stepper-step';
import { SprintContextStep } from '@/components/onboarding/steps/sprint-context-step';
import { CategoryLevelStep } from '@/components/onboarding/steps/category-level-step';
import { CompleteStep } from '@/components/onboarding/steps/complete-step';
import { EnvironmentStep } from '@/components/onboarding/steps/environment-step';
import { EquipmentStep } from '@/components/onboarding/steps/equipment-step';
import { EquipmentEnvironmentStep } from '@/components/onboarding/steps/equipment-environment-step';
import { GenderStep } from '@/components/onboarding/steps/gender-step';
import { InjuriesStep } from '@/components/onboarding/steps/injuries-step';
import { InjuriesConfirmStep } from '@/components/onboarding/steps/injuries-confirm-step';
import { NameStep } from '@/components/onboarding/steps/name-step';
import { NotificationSetupStep } from '@/components/onboarding/steps/notification-setup-step';
import { PersonalizationStep } from '@/components/onboarding/steps/personalization-step';
import { RatingStep } from '@/components/onboarding/steps/rating-step';
import { ReferralCodeStep } from '@/components/onboarding/steps/referral-code-step';
import { SportStep } from '@/components/onboarding/steps/sport-step';
import { TrackingStep } from '@/components/onboarding/steps/tracking-step';
import { TrialOfferStep } from '@/components/onboarding/steps/trial-offer-step';
import { PlanReadyStep } from '@/components/onboarding/steps/plan-ready-step';
import { WelcomeStep } from '@/components/onboarding/steps/welcome-step';
import { WorkoutPrefsStep } from '@/components/onboarding/steps/workout-prefs-step';
import { WeeklyScheduleStep } from '@/components/onboarding/steps/weekly-schedule-step';
import { OnboardingStep } from '@/components/onboarding/types';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ChatOnboarding } from '@/components/chat-onboarding/chat-onboarding';
import { useChatOnboardingEnabled } from '@/hooks/use-chat-onboarding-enabled';

function ClassicOnboarding() {
    const { t } = useTranslation();
    const environmentIds = useOnboardingStore((s) => s.environmentIds);
    const equipmentIds = useOnboardingStore((s) => s.equipmentIds);

    const steps: OnboardingStep[] = [

        { component: WelcomeStep, theme: 'dark', showProgressIndicator: false, showContinueButton: false },
        {
            component: TrackingStep, theme: 'dark', initialCanContinue: true,
            preContinue: () => onboardingEvents.trackingPermission('classic'),
        },
        { component: AttributionStep, theme: 'dark', initialCanContinue: false },
        { component: NameStep, theme: 'dark', initialCanContinue: false },
        {
            component: BirthdayStep, theme: 'dark', initialCanContinue: false,
            // Alter + Altersgruppe als PostHog-Person-Property — feuert genau
            // einmal beim Weiterklicken statt bei jedem Wheel-Tick
            preContinue: async () => onboardingEvents.ageSelected('classic'),
        },
        { component: GenderStep, theme: 'dark', initialCanContinue: false },
        { component: BodyStep, theme: 'dark', initialCanContinue: false },
        // Config-Reihenfolge spiegelt den Plan-Wizard: Orte → Equipment →
        // Zuordnung → Ziele → Sport-Woche → Trainingstage (mit Sport-Hints) → Verletzungen
        {
            component: SportStep, theme: 'dark', initialCanContinue: false,
            // Sport als PostHog-Person-Property — Auswertungen nach Sportart
            preContinue: async () => onboardingEvents.sportSelected('classic'),
        },
        {
            component: CategoryLevelStep, theme: 'dark', initialCanContinue: true,
            // Ein Event pro Kategorie — PostHog-Breakdown „category" zeigt,
            // wo sich die User im Schnitt einschätzen
            preContinue: async () => onboardingEvents.categoryLevelsSelected('classic'),
        },
        {
            component: EnvironmentStep, theme: 'dark', initialCanContinue: false,
            // Ein Event pro Environment — PostHog-Breakdown „environment" zeigt,
            // wo die Mehrheit trainiert
            preContinue: async () => onboardingEvents.environmentsSelected('classic'),
        },
        { component: EquipmentStep, theme: 'dark', initialCanContinue: true },
        { component: EquipmentEnvironmentStep, theme: 'dark', initialCanContinue: true, shouldSkip: () => environmentIds.length <= 1 || equipmentIds.length === 0 },
        { component: PillarStepperStep, theme: 'dark', initialCanContinue: true },
        // Übersprungen, wenn die Sprint-Säule für den Sport versteckt ist (Preset 0)
        { component: SprintContextStep, theme: 'dark', initialCanContinue: false, shouldSkip: () => !useOnboardingStore.getState().pillarLevels.some((l) => l.slug === 'sprints' || l.slug === 'cod') },
        { component: WeeklyScheduleStep, theme: 'dark', initialCanContinue: true },
        { component: WorkoutPrefsStep, theme: 'dark', initialCanContinue: false },
        { component: InjuriesStep, theme: 'dark', initialCanContinue: true },
        {
            component: InjuriesConfirmStep, theme: 'dark', initialCanContinue: false,
            // Nichts zu extrahieren, wenn das Freitext-Feld leer ist
            shouldSkip: () => !useOnboardingStore.getState().schedule_notes?.trim(),
            preContinue: () => onboardingEvents.confirmInjuries('classic'),
        },
        // Notifications + Review erst NACH den Eingaben — der User ist
        // investiert und sagt eher Ja. Kein Continue beim Mock-Dialog:
        // der triggert den echten Prompt und navigiert selbst weiter
        { component: NotificationSetupStep, theme: 'dark', showContinueButton: false },
        { component: RatingStep, theme: 'dark', initialCanContinue: true },
        { component: CompleteStep, theme: 'dark', continueButtonText: t('onboarding.btn_create_plan') },
        { component: PersonalizationStep, theme: 'dark', showProgressIndicator: false, showContinueButton: false },
        { component: ReferralCodeStep, theme: 'dark', initialCanContinue: true },
        // Plan-Teaser vor der Paywall: „Dein Plan steht" mit echten Daten
        { component: PlanReadyStep, theme: 'dark', initialCanContinue: true, continueButtonText: t('onboarding.plan_ready_cta') },
        { component: TrialOfferStep, theme: 'dark', continueButtonText: t('onboarding.btn_try_free') },
    ];

    return <OnboardingProgressWrapper steps={steps} />;
}

export default function OnboardingScreen() {
    const chatEnabled = useChatOnboardingEnabled();
    if (chatEnabled === 'loading') return <View style={{ flex: 1, backgroundColor: '#000' }} />;
    return chatEnabled ? <ChatOnboarding /> : <ClassicOnboarding />;
}
