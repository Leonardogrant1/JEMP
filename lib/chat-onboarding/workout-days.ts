// Reine Logik der Trainingstage-Frage im Chat: Auswahl, Coach-Zeilen, Fehlertexte.
import { getSportKind } from '@/constants/sports';
import { computeLoadProfile } from '@/lib/load-profile';
import type { OnboardingState } from '@/stores/onboarding-store';
import type { TFunction } from 'i18next';
import { workoutDayLimits, type WorkoutDaysRejection } from './schedule';
import { asksGameDays, isSeasonalSport } from './writes';

/** Tippen auf einen Tag: Gesperrtes bleibt aus, über max geht nichts dazu, Abwählen geht immer. */
export function nextSelection(
    value: number[], day: number, locked: number[], max = 7,
): { next: number[]; limitHit: boolean } {
    if (locked.includes(day)) return { next: value, limitHit: false };
    if (value.includes(day)) return { next: value.filter((d) => d !== day), limitHit: false };
    if (value.length >= max) return { next: value, limitHit: true };
    return { next: [...value, day].sort((a, b) => a - b), limitHit: false };
}

/** Frage samt Hinweisen: markierte Sport-Tage, gesperrte Spieltage, Belastungs-Limit. */
export function workoutDaysCoachLines(s: OnboardingState, t: TFunction): string[] {
    const { min, max, locked } = workoutDayLimits(s.weekly_schedule, s.pillarLevels, s.sprints_covered_by_club ?? false);
    if (max === 0) return [t('chat_onboarding.workout_no_free_day')];

    const lines = [min === max
        ? t('chat_onboarding.workout_question_exact', { n: min })
        : t('chat_onboarding.workout_question', { min, max })];

    const sessions = s.weekly_schedule?.sessions ?? [];
    const marks: string[] = [];
    if (sessions.some((x) => x.type === 'team_training')) {
        marks.push(t(getSportKind(s.sport_slug) === 'match'
            ? 'chat_onboarding.workout_marks_training'
            : 'chat_onboarding.workout_marks_training_other'));
    }
    if (locked.length > 0) marks.push(t('chat_onboarding.workout_games_locked'));
    if (marks.length > 0) lines.push(marks.join(' '));

    if (computeLoadProfile(sessions).load_profile !== 'low') {
        lines.push(max === 1
            ? t('chat_onboarding.workout_load_limit_one')
            : t('chat_onboarding.workout_load_limit', { max }));
    }
    return lines;
}

/** Hinweis beim Antippen eines weiteren Tages über der Obergrenze. */
export function workoutLimitText(max: number, t: TFunction): string {
    return max === 1
        ? t('chat_onboarding.workout_limit_reached_one')
        : t('chat_onboarding.workout_limit_reached', { max });
}

/** Warum die Auswahl nicht geht — nach Grund und Lage des Tages. */
export function workoutDaysErrorText(res: WorkoutDaysRejection, dayName: (day: number) => string, t: TFunction): string {
    switch (res.reason) {
        case 'no_free_day': return t('chat_onboarding.workout_no_free_day');
        case 'locked_day': return t('chat_onboarding.workout_locked_day', { day: dayName(res.day) });
        case 'too_few': return t('chat_onboarding.workout_too_few', { min: res.min });
        case 'too_many': return res.max === 1
            ? workoutLimitText(1, t)
            : t('chat_onboarding.workout_too_many', { max: res.max });
        case 'dropped': return t(res.position === 'md1' || res.position === 'md2'
            ? 'chat_onboarding.workout_dropped_near_game'
            : 'chat_onboarding.workout_dropped_load', { day: dayName(res.day) });
    }
}

/**
 * Rücksprung-Ziel, wenn kein Tag frei ist. Saison-Sport ohne laufende Saison geht
 * zuerst zur Phase: writeSportDays würde dort alle Spieltage löschen.
 */
export function sportWeekNodeId(s: OnboardingState): 'game_days' | 'phase' | 'sport_days' {
    if (asksGameDays(s)) return 'game_days';
    return isSeasonalSport(s) ? 'phase' : 'sport_days';
}
