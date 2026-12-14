import type { AthleticGroup } from '@/constants/athletic-groups';
import type { ChatVariant } from '@/components/chat-onboarding/flow-types';
import { getSportKind } from '@/constants/sports';
import { getSessionTypes } from '@/helpers/plan-generation-helpers';
import { computeLoadProfile } from '@/lib/load-profile';
import { trackerManager } from '@/lib/tracking/tracker-manager';
import type { OnboardingState } from '@/stores/onboarding-store';
import type { WeeklySchedule, WeeklyScheduleSession } from '@/types/user-data';
import type { TFunction } from 'i18next';

const DAY_SHORT_KEYS = [
    'onboarding.workout_prefs_day_mon',
    'onboarding.workout_prefs_day_tue',
    'onboarding.workout_prefs_day_wed',
    'onboarding.workout_prefs_day_thu',
    'onboarding.workout_prefs_day_fri',
    'onboarding.workout_prefs_day_sat',
    'onboarding.workout_prefs_day_sun',
] as const;

/** 1 = Montag … 7 = Sonntag → „Mo“ */
export function dayShort(t: TFunction, day: number): string {
    return t(DAY_SHORT_KEYS[day - 1]);
}

/** Nutzer-Blase für eine Tagesauswahl: „Di, Do, Sa“ */
export function dayList(t: TFunction, days: number[]): string {
    return [...days].sort((a, b) => a - b).map((d) => dayShort(t, d)).join(', ');
}

export function groupTitle(t: TFunction, g: AthleticGroup): string {
    return t(`chat_onboarding.group_${g}_title`);
}

/**
 * Anzeigename der Sportart für Coach-Texte. Gruppen-Fallbacks zeigen den
 * eingegebenen Freitext; „Ich will nur athletischer werden“ hat keinen Namen (null).
 */
export function sportLabel(s: OnboardingState, t: TFunction): string | null {
    const slug = s.sport_slug;
    if (!slug) return null;
    if (slug.startsWith('group_') || slug === 'other') {
        if (s.sport_free_text) return s.sport_free_text;
        if (slug === 'other') return null;
        return s.athletic_group ? groupTitle(t, s.athletic_group) : null;
    }
    return t(`sport.${slug}`);
}

/** Reaktion auf die Sport-Woche, je nach Belastung (computeLoadProfile). */
export function loadReaction(t: TFunction, weekly: WeeklySchedule | undefined, sportSlug: string | null): string {
    const profile = computeLoadProfile(weekly?.sessions ?? []).load_profile;
    if (profile === 'high') {
        return t(getSportKind(sportSlug) === 'match' ? 'chat_onboarding.load_high_match' : 'chat_onboarding.load_high_other');
    }
    return t(profile === 'medium' ? 'chat_onboarding.load_medium' : 'chat_onboarding.load_low');
}

/** Typ-Label eines Sport-Tags exakt wie im sport-day-editor: Training / Spiel · Kampf · Wettkampf. */
export function sessionTypeLabel(t: TFunction, sportSlug: string | null, type: WeeklyScheduleSession['type']): string {
    const entry = getSessionTypes(sportSlug).find((x) => x.key === type);
    return entry ? t(entry.labelKey) : t('onboarding.weekly_schedule_type_training');
}

/** Chat-Events tragen die Variante des Ablaufs (Onboarding 'chat', Plan-Chat 'plan_chat'). */
export function trackChat(variant: ChatVariant, event: string, props: Record<string, unknown> = {}): void {
    trackerManager.track(event, { ...props, onboarding_variant: variant });
}
