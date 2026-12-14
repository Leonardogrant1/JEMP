// Ablauf des Chat-Onboardings (Spec §7): feste Knotenliste, IDs und Reihenfolge
// sind verbindlich. ask-Knoten: Coach-Blasen + Antwort-Widget, Schreiben über die
// reinen write-Funktionen aus lib/chat-onboarding/writes.ts. screen-Knoten:
// bestehende Step-Komponenten des klassischen Onboardings, unverändert — seit
// Iteration 1 nur noch die Abschluss-Strecke ab CompleteStep; alles davor
// (Tracking bis Bewertung) bleibt im Chat.
import { CompleteStep } from '@/components/onboarding/steps/complete-step';
import { PersonalizationStep } from '@/components/onboarding/steps/personalization-step';
import { PlanReadyStep } from '@/components/onboarding/steps/plan-ready-step';
import { ReferralCodeStep } from '@/components/onboarding/steps/referral-code-step';
import { TrialOfferStep } from '@/components/onboarding/steps/trial-offer-step';
import { phaseQuestionFor } from '@/constants/athletic-groups';
import { asksGameDays, gameDaysOf, isSeasonalSport } from '@/lib/chat-onboarding/writes';
import type { OnboardingState } from '@/stores/onboarding-store';
import type { TFunction } from 'i18next';
import type { AskNode, ChatNode } from './flow-types';
import { visibleCategorySlugs } from './flow-types';
import {
    AttributionAnswer, GenderAnswer, InjuriesAnswer, InjuriesConfirmAnswer, NameAnswer, TrackingAnswer,
} from './nodes/about-nodes';
import {
    BirthdayAnswer, HeightAnswer, NotificationsAnswer, RatingAnswer, WeightAnswer,
} from './nodes/body-nodes';
import { groupTitle, sportLabel } from './nodes/shared';
import {
    GameDaysAnswer, GroupPickAnswer, PhaseAnswer, SportAnswer, SportConfirmAnswer, SportDaysAnswer,
    SportIntensityAnswer, asksSportIntensity,
} from './nodes/sport-nodes';
import {
    EnvEquipmentAnswer, EnvironmentAnswer, EQUIPMENT_ENV_ORDER, envIdOf, equipmentQuestionKeys,
    ExperienceAnswer, LEVEL_ORDER, LevelAnswer, PillarsAnswer, PillarsEditAnswer, SprintClubAnswer,
    SprintDistanceAnswer, sportMarksHint, WeekPlanAnswer, workoutDayBounds, WorkoutDaysAnswer,
    type EquipmentEnvSlug, type LevelSlug,
} from './nodes/training-nodes';

// Re-Export der reinen write-Funktionen je ask-Knoten (Tests rufen sie ohne Rendering auf)
export * from '@/lib/chat-onboarding/writes';

const hasProviderName = (s: OnboardingState) => !!(s.name_source && s.first_name);

function sportConfirmCoach(s: OnboardingState, t: TFunction): string[] {
    const group = s.athletic_group ?? 'general';
    const label = sportLabel(s, t);
    let reaction: string;
    if (group === 'general') {
        reaction = label
            ? t('chat_onboarding.reaction_general_sport', { sport: label })
            : t('chat_onboarding.reaction_general');
    } else {
        // Gruppenname exakt wie Spec §6
        reaction = t(`chat_onboarding.reaction_${group}`, { sport: label ?? groupTitle(t, group), group: groupTitle(t, group) });
    }
    return [reaction, t('chat_onboarding.confirm_question')];
}

function sportDaysCoach(s: OnboardingState, t: TFunction): string[] {
    if (s.athletic_group === 'general') return [t('chat_onboarding.days_question_general')];
    // Saison-Sport: Spieltage sind schon gefragt (falls in der Saison), jetzt nur Training
    if (isSeasonalSport(s)) {
        return gameDaysOf(s).length > 0
            ? [t('chat_onboarding.days_question_training'), t('chat_onboarding.days_question_games_marked')]
            : [t('chat_onboarding.days_question_training')];
    }
    // Kampf-/Individualsport: datumsbasiert, keine Spieltage
    return [t('chat_onboarding.days_question_other', { sport: sportLabel(s, t) ?? '' })];
}

function levelNode(slug: LevelSlug): AskNode {
    return {
        id: `level_${slug}`,
        kind: 'ask',
        chapter: 2,
        // Andere Fragen hängen nicht an der Einschätzung → nach Korrektur direkt weiter
        edit: 'resume',
        // Nur Kategorien, die für den Sport sichtbar sind (Relevanz > 0, aktiv)
        skip: (_s, rt) => !visibleCategorySlugs(rt.data).has(slug),
        coach: (_s, t) => [t(`chat_onboarding.level_question_${slug}`)],
        render: (ctx) => <LevelAnswer ctx={ctx} slug={slug} />,
    };
}

/** Equipment pro gewähltem Ort (klassisch: equipment-step + equipment-environment-step). */
function equipmentNode(slug: EquipmentEnvSlug): AskNode {
    return {
        id: `equipment_${slug}`,
        kind: 'ask',
        chapter: 2,
        skip: (s) => !envIdOf(s, slug),
        coach: (_s, t) => equipmentQuestionKeys(slug).map((k) => t(k)),
        render: (ctx) => <EnvEquipmentAnswer ctx={ctx} slug={slug} />,
    };
}

const hasSprintPillar = (s: OnboardingState) => s.pillarLevels.some((l) => l.slug === 'sprints' || l.slug === 'cod');

export const CHAT_FLOW: ChatNode[] = [
    // Vor dem Kapitel-Balken (kein Zurück in die ATT-Abfrage), aber als Chat
    {
        id: 'tracking', kind: 'ask', chapter: null,
        coach: (_s, t) => [t('chat_onboarding.tracking_intro'), t('chat_onboarding.tracking_body')],
        render: (ctx) => <TrackingAnswer ctx={ctx} />,
    },

    // ── Kapitel 1 · Dein Sport ───────────────────────────────────────────
    {
        id: 'name', kind: 'ask', chapter: 1,
        edit: 'resume',
        // Name von Apple/Google → keine Frage, der Sport-Knoten begrüßt mit Namen
        skip: hasProviderName,
        // Der Coach hat sich schon in der Tracking-Blase vorgestellt
        coach: (_s, t) => [t('chat_onboarding.name_question')],
        render: (ctx) => <NameAnswer ctx={ctx} />,
    },
    {
        id: 'sport', kind: 'ask', chapter: 1,
        coach: (s, t) => {
            // Erneut gefragt (Andere Sportart / Zurück) → ohne Begrüßung
            if (hasProviderName(s) && !s.sport_id) {
                return [t('chat_onboarding.name_greeting', { name: s.first_name }), t('chat_onboarding.sport_question_plain')];
            }
            return [s.first_name
                ? t('chat_onboarding.sport_question', { name: s.first_name })
                : t('chat_onboarding.sport_question_plain')];
        },
        render: (ctx) => <SportAnswer ctx={ctx} />,
    },
    {
        id: 'sport_group_pick', kind: 'ask', chapter: 1,
        skip: (_s, rt) => rt.local.sportResolution !== 'pick_group',
        coach: (_s, t, rt) => [t('chat_onboarding.sport_unmatched', { text: rt.local.unmatchedText ?? '' })],
        render: (ctx) => <GroupPickAnswer ctx={ctx} />,
    },
    {
        id: 'sport_confirm', kind: 'ask', chapter: 1,
        coach: sportConfirmCoach,
        render: (ctx) => <SportConfirmAnswer ctx={ctx} />,
    },
    {
        id: 'phase', kind: 'ask', chapter: 1,
        edit: 'resume',
        skip: (s) => phaseQuestionFor(s) === 'none',
        coach: (s, t) => [phaseQuestionFor(s) === 'season'
            ? t('chat_onboarding.phase_season_question')
            : t('chat_onboarding.phase_competition_question')],
        render: (ctx) => <PhaseAnswer ctx={ctx} />,
    },
    {
        // Nur Saison-Sport (match) in der laufenden Saison — Kampf/Individual haben ein Datum statt Spieltagen
        id: 'game_days', kind: 'ask', chapter: 1,
        skip: (s) => !asksGameDays(s),
        coach: (_s, t) => [t('chat_onboarding.game_days_question')],
        render: (ctx) => <GameDaysAnswer ctx={ctx} />,
    },
    {
        id: 'sport_days', kind: 'ask', chapter: 1,
        coach: sportDaysCoach,
        render: (ctx) => <SportDaysAnswer ctx={ctx} />,
    },
    {
        // Intensität je Trainingstag wie im sport-day-editor (Spiele ohne Regler)
        id: 'sport_intensity', kind: 'ask', chapter: 1,
        skip: (s) => !asksSportIntensity(s),
        coach: (_s, t) => [t('chat_onboarding.sport_intensity_question')],
        render: (ctx) => <SportIntensityAnswer ctx={ctx} />,
        // Regler-Drag darf nicht vom Dock-ScrollView geschluckt werden — das Widget scrollt selbst
        dock: { scroll: false, maxHeight: 0.62 },
    },

    // ── Kapitel 2 · Dein Training ────────────────────────────────────────
    {
        id: 'experience', kind: 'ask', chapter: 2,
        coach: (_s, t) => [t('chat_onboarding.experience_question')],
        render: (ctx) => <ExperienceAnswer ctx={ctx} />,
    },
    ...LEVEL_ORDER.map(levelNode),
    {
        id: 'pillars', kind: 'ask', chapter: 2,
        coach: (s, t) => {
            const label = sportLabel(s, t);
            return [label
                ? t('chat_onboarding.pillars_intro', { sport: label })
                : t('chat_onboarding.pillars_intro_plain')];
        },
        render: (ctx) => <PillarsAnswer ctx={ctx} />,
    },
    {
        id: 'pillars_edit', kind: 'ask', chapter: 2,
        skip: (_s, rt) => !rt.local.customizePillars,
        coach: (_s, t) => [t('chat_onboarding.pillars_edit_question')],
        render: (ctx) => <PillarsEditAnswer ctx={ctx} />,
        // Bis zu 7 Stepper-Zeilen: höheres Dock, scrollt
        dock: { maxHeight: 0.62 },
    },
    {
        id: 'sprint_club', kind: 'ask', chapter: 2,
        skip: (s) => !hasSprintPillar(s),
        coach: (_s, t) => [t('chat_onboarding.sprint_club_question')],
        render: (ctx) => <SprintClubAnswer ctx={ctx} />,
    },
    {
        id: 'sprint_distance', kind: 'ask', chapter: 2,
        edit: 'resume',
        skip: (s) => !hasSprintPillar(s),
        coach: (_s, t) => [t('chat_onboarding.sprint_distance_question')],
        render: (ctx) => <SprintDistanceAnswer ctx={ctx} />,
    },
    {
        id: 'environment', kind: 'ask', chapter: 2,
        coach: (_s, t) => [t('chat_onboarding.environment_question')],
        render: (ctx) => <EnvironmentAnswer ctx={ctx} />,
    },
    ...EQUIPMENT_ENV_ORDER.map(equipmentNode),
    {
        id: 'workout_days', kind: 'ask', chapter: 2,
        coach: (s, t) => {
            const { min, max } = workoutDayBounds(s);
            const question = min === max
                ? t('chat_onboarding.workout_question_exact', { n: min })
                : t('chat_onboarding.workout_question', { min, max });
            // Hinweis auf die markierten Sport-Tage nur, wenn es welche gibt
            const hint = sportMarksHint(s, t);
            return hint ? [question, hint] : [question];
        },
        render: (ctx) => <WorkoutDaysAnswer ctx={ctx} />,
    },
    {
        // Wochenplan: Dauer (+ Ort bei mehreren Orten) je Tag, wie training-day-editor
        id: 'week_plan', kind: 'ask', chapter: 2,
        coach: (s, t) => [t(s.environmentIds.length > 1 ? 'chat_onboarding.week_plan_question_env' : 'chat_onboarding.week_plan_question')],
        render: (ctx) => <WeekPlanAnswer ctx={ctx} />,
        dock: { maxHeight: 0.62 },
    },
    {
        id: 'injuries', kind: 'ask', chapter: 2,
        coach: (_s, t) => [t('chat_onboarding.injuries_question')],
        render: (ctx) => <InjuriesAnswer ctx={ctx} />,
    },
    {
        id: 'injuries_confirm', kind: 'ask', chapter: 2,
        skip: (s) => !s.schedule_notes?.trim(),
        // Coach-Frage kommt erst nach der Extraktion (Widget)
        coach: () => [],
        render: (ctx) => <InjuriesConfirmAnswer ctx={ctx} />,
    },

    // ── Kapitel 3 · Über dich ────────────────────────────────────────────
    {
        id: 'gender', kind: 'ask', chapter: 3,
        edit: 'resume',
        coach: (s, t) => [
            s.first_name
                ? t('chat_onboarding.gender_intro', { name: s.first_name })
                : t('chat_onboarding.gender_intro_plain'),
            t('chat_onboarding.gender_question'),
        ],
        render: (ctx) => <GenderAnswer ctx={ctx} />,
    },
    {
        id: 'attribution', kind: 'ask', chapter: 3,
        edit: 'resume',
        coach: (_s, t) => [t('chat_onboarding.attribution_question')],
        render: (ctx) => <AttributionAnswer ctx={ctx} />,
    },

    // ── Kapitel 4 · Dein Körper (+ Erinnerungen und Bewertung, kein 5. Kapitel) ──
    {
        id: 'birthday', kind: 'ask', chapter: 4,
        edit: 'resume',
        coach: (_s, t) => [t('chat_onboarding.birthday_question')],
        render: (ctx) => <BirthdayAnswer ctx={ctx} />,
        dock: { scroll: false },
    },
    {
        id: 'height', kind: 'ask', chapter: 4,
        edit: 'resume',
        coach: (_s, t) => [t('chat_onboarding.height_question')],
        render: (ctx) => <HeightAnswer ctx={ctx} />,
        dock: { scroll: false },
    },
    {
        id: 'weight', kind: 'ask', chapter: 4,
        edit: 'resume',
        coach: (_s, t) => [t('chat_onboarding.weight_question')],
        render: (ctx) => <WeightAnswer ctx={ctx} />,
        dock: { scroll: false },
    },
    {
        id: 'notifications', kind: 'ask', chapter: 4,
        edit: false,
        coach: (_s, t) => [t('chat_onboarding.notifications_question')],
        render: (ctx) => <NotificationsAnswer ctx={ctx} />,
    },
    {
        id: 'rating', kind: 'ask', chapter: 4,
        edit: false,
        coach: (_s, t) => [t('onboarding.rating_social'), t('chat_onboarding.rating_ask')],
        render: (ctx) => <RatingAnswer ctx={ctx} />,
    },

    // ── Abschluss: wie app/onboarding.tsx, ohne Kapitel-Balken ──────────
    {
        id: 'complete', kind: 'screen', chapter: null, component: CompleteStep,
        continueButtonText: (t) => t('onboarding.btn_create_plan'),
    },
    { id: 'personalization', kind: 'screen', chapter: null, component: PersonalizationStep, showContinueButton: false },
    { id: 'referral', kind: 'screen', chapter: null, component: ReferralCodeStep, initialCanContinue: true },
    {
        id: 'plan_ready', kind: 'screen', chapter: null, component: PlanReadyStep, initialCanContinue: true,
        continueButtonText: (t) => t('onboarding.plan_ready_cta'),
    },
    {
        id: 'trial_offer', kind: 'screen', chapter: null, component: TrialOfferStep,
        continueButtonText: (t) => t('onboarding.btn_try_free'),
    },
];
