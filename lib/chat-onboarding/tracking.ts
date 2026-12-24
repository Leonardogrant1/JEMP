import { getSportKind } from '@/constants/sports';
import { computeLoadProfile } from '@/lib/load-profile';
import type { OnboardingState } from '@/stores/onboarding-store';
import { SPORT_DAY_INTENSITY, type WorkoutDaysRejection } from './schedule';
import { gameDaysOf, trainingDaysOf, type WeekPlanDay } from './writes';

// Event-Properties für die Chat-Fragen, die das klassische Onboarding nicht
// einzeln getrackt hat (Sport-Woche, Equipment je Ort, Athletik-Woche).
// Pure Funktionen auf dem Store-Stand NACH dem Schreiben; $set legt die
// Werte zusätzlich als PostHog-Person-Properties ab.

type Props = Record<string, unknown>;

function sessionsOf(s: OnboardingState) {
    return s.weekly_schedule?.sessions ?? [];
}

function sportDaysOf(s: OnboardingState): Set<number> {
    return new Set(sessionsOf(s).map((x) => x.day_of_week));
}

/** Ganze Wochen bis zum Wettkampf (ab heute, lokal), vergangene Daten → 0. */
export function weeksUntil(isoDate: string, now: Date = new Date()): number {
    const target = new Date(`${isoDate}T00:00:00`);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.floor((target.getTime() - today.getTime()) / (7 * 86400000)));
}

/**
 * Saison-Phase (Saison-Sport) bzw. Wettkampf geplant + Datum (Kampf/Individual).
 * Auf dem Store-Stand nach writePhase; die jeweils andere Art wird am Profil geleert.
 */
export function phaseProps(s: OnboardingState, kind: 'season' | 'competition', now: Date = new Date()): Props {
    const sportKind = getSportKind(s.sport_slug);
    if (kind === 'season') {
        return {
            phase_type: 'season',
            phase: s.season_phase,
            sport: s.sport_slug,
            sport_kind: sportKind,
            $set: { season_phase: s.season_phase, has_competition: null, competition_date: null },
        };
    }
    const date = s.competition_date;
    const weeks = date ? weeksUntil(date, now) : null;
    return {
        phase_type: 'competition',
        has_competition: !!date,
        competition_date: date,
        weeks_until_competition: weeks,
        sport: s.sport_slug,
        sport_kind: sportKind,
        $set: { season_phase: null, has_competition: !!date, competition_date: date },
    };
}

/** Phase-Kontext für spätere Events, damit sie sich danach aufschlüsseln lassen. */
function phaseContext(s: OnboardingState): Props {
    return {
        season_phase: s.season_phase,
        has_competition: !!s.competition_date,
    };
}

/** Sport-Woche nach Spieltagen, Trainingstagen oder Intensitäten — gleiche Kennzahlen für alle drei. */
export function sportWeekProps(s: OnboardingState): Props {
    const { load_score, load_profile } = computeLoadProfile(sessionsOf(s));
    const sportSessions = sessionsOf(s).length;
    return {
        sport: s.sport_slug,
        ...phaseContext(s),
        training_days: trainingDaysOf(s),
        training_days_count: trainingDaysOf(s).length,
        game_days: gameDaysOf(s),
        game_days_count: gameDaysOf(s).length,
        load_score,
        load_profile,
        $set: { sport_sessions_per_week: sportSessions, sport_load_profile: load_profile },
    };
}

/** Intensitäten der Trainingstage (Spiele haben keinen Regler). */
export function sportIntensityProps(s: OnboardingState): Props {
    const intensities = sessionsOf(s)
        .filter((x) => x.type === 'team_training')
        .map((x) => x.intensity);
    const avg = intensities.length > 0
        ? Math.round((intensities.reduce((a, b) => a + b, 0) / intensities.length) * 10) / 10
        : null;
    return {
        ...sportWeekProps(s),
        intensities,
        avg_intensity: avg,
        min_intensity: intensities.length > 0 ? Math.min(...intensities) : null,
        max_intensity: intensities.length > 0 ? Math.max(...intensities) : null,
        changed_from_default_count: intensities.filter((i) => i !== SPORT_DAY_INTENSITY).length,
    };
}

/** Equipment je Ort: „Passt“ (alles) vs. angepasst, wie viel abgewählt. */
export function equipmentProps(environment: string, mode: 'ok' | 'custom', available: number, selected: number): Props {
    return {
        environment,
        mode,
        available_count: available,
        selected_count: selected,
        deselected_count: Math.max(0, available - selected),
    };
}

/** Athletik-Tage und Überschneidung mit Sport-Terminen. */
export function workoutDaysProps(s: OnboardingState): Props {
    const days = [...(s.preferred_workout_days ?? [])].sort((a, b) => a - b);
    const sportDays = sportDaysOf(s);
    return {
        days,
        days_count: days.length,
        overlap_sport_days_count: days.filter((d) => sportDays.has(d)).length,
        $set: { workout_days_per_week: days.length },
    };
}

/** Abgelehnte Auswahl (zu wenig/zu viele Tage, Spieltag, ungünstige Lage) — zeigt, wo der Cap Reibung erzeugt. */
export function workoutDaysRejectedProps(attempted: number, reason: WorkoutDaysRejection['reason'], min: number, max: number): Props {
    return { attempted_count: attempted, reason, min, max };
}

/** Wochenplan: Dauer je Tag, ob an Sport-Tagen die empfohlene kurze Einheit blieb, Orte. */
export function weekPlanProps(s: OnboardingState, days: WeekPlanDay[]): Props {
    const sportDays = sportDaysOf(s);
    const minutes = days.map((d) => d.minutes);
    const onSportDays = days.filter((d) => sportDays.has(d.day));
    const avg = minutes.length > 0
        ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length)
        : null;
    return {
        days_count: days.length,
        durations: minutes,
        avg_duration: avg,
        sport_day_sessions: onSportDays.length,
        sport_day_short_kept: onSportDays.filter((d) => d.minutes === 30).length,
        multi_environment: s.environmentIds.length > 1,
        environments_used: new Set(days.map((d) => d.environmentId).filter(Boolean)).size,
        $set: { avg_session_minutes: avg },
    };
}
