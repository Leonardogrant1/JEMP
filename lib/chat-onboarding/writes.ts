// Reine Schreib-Funktionen der Chat-Onboarding-Knoten: (state, answer) → Patch.
// Kein Supabase, kein React — geladene Listen kommen über die Antwort rein.
// Die Engine wendet den Patch per store.set an; Tests rufen sie direkt auf.
import type { AthleticGroup } from '@/constants/athletic-groups';
import { getSportKind } from '@/constants/sports';
import { resetDownstreamOfSport } from '@/lib/chat-onboarding/flow-nav';
import { buildWeeklySchedule, clampIntensity } from '@/lib/chat-onboarding/schedule';
import { ANCHOR_SCORES, buildCategoryLevels, type Experience } from '@/lib/chat-onboarding/scores';
import { birthDateError, toIsoDate, type BirthParts } from '@/lib/birth-date';
import { ftInToCm, lbToKg, type UnitSystem } from '@/lib/body-units';
import { envRefs, preferredEnvironmentId } from '@/lib/day-environments';
import { normalizeToBudget, type PillarLevel } from '@/lib/pillar-budget';
import type { CategoryLevel, EquipmentEnvironment, OnboardingState } from '@/stores/onboarding-store';
import type { Gender, SessionDuration } from '@/types/database';

type Patch = Partial<OnboardingState>;

export type CategoryRef = { id: string; slug: string };
export type LevelAnswer = number | 'unknown';
export type SeasonPhase = 'off_season' | 'pre_season' | 'in_season';
export type SprintDistance = 'under_20m' | '20_40m' | 'over_40m';
export type DurationMinutes = 30 | 45 | 60 | 90;

const COMPETITION_TYPES = new Set(['game', 'tournament']);

// ── Kapitel 1 ────────────────────────────────────────────────────────────

export function writeName(_s: OnboardingState, a: { firstName: string }): Patch {
    return { first_name: a.firstName.trim() };
}

/** Sportwahl (Chip, Freitext, Gruppe, „nur athletischer“). Sportwechsel setzt alles Abhängige zurück. */
export function writeSport(
    s: OnboardingState,
    a: { sportId: string; slug: string; group: AthleticGroup; freeText: string | null },
): Patch {
    const changed = s.sport_id !== a.sportId;
    return {
        ...(changed ? resetDownstreamOfSport() : {}),
        sport_id: a.sportId,
        sport_slug: a.slug,
        athletic_group: a.group,
        sport_free_text: a.freeText?.trim() || null,
    };
}

/** Freitext ohne Zuordnung: nur den Rohtext merken, die Gruppenwahl setzt danach den Sport. */
export function writeSportUnmatched(_s: OnboardingState, a: { freeText: string }): Patch {
    return { sport_free_text: a.freeText.trim() || null };
}

export function sportDaysOf(s: OnboardingState): number[] {
    return (s.weekly_schedule?.sessions ?? []).map((x) => x.day_of_week).sort((a, b) => a - b);
}

/** Spieltage der Woche (Typ 'game', Altbestand 'tournament' mitgezählt). */
export function gameDaysOf(s: OnboardingState): number[] {
    return (s.weekly_schedule?.sessions ?? [])
        .filter((x) => COMPETITION_TYPES.has(x.type))
        .map((x) => x.day_of_week)
        .sort((a, b) => a - b);
}

/** Trainingstage der Woche — die mit Intensitäts-Regler (wie im sport-day-editor). */
export function trainingDaysOf(s: OnboardingState): number[] {
    return (s.weekly_schedule?.sessions ?? [])
        .filter((x) => x.type === 'team_training')
        .map((x) => x.day_of_week)
        .sort((a, b) => a - b);
}

/**
 * Saison-Sportart (Team-/Feld-/Rückschlagsport mit wöchentlichen Spielen).
 * Kampf- und Individualsport sind datumsbasiert: Wettkampf-Datum statt Spieltage.
 */
export function isSeasonalSport(s: Pick<OnboardingState, 'athletic_group' | 'sport_slug'>): boolean {
    return s.athletic_group !== 'general' && getSportKind(s.sport_slug) === 'match';
}

/** Spieltage werden nur in der laufenden Saison gefragt (und gespeichert). */
export function asksGameDays(s: Pick<OnboardingState, 'athletic_group' | 'sport_slug' | 'season_phase'>): boolean {
    return isSeasonalSport(s) && s.season_phase === 'in_season';
}

type SportStatus = 'none' | 'training' | 'competition';

function sportStatusOf(sessions: { day_of_week: number; type: string }[], day: number): SportStatus {
    const x = sessions.find((d) => d.day_of_week === day);
    if (!x) return 'none';
    return COMPETITION_TYPES.has(x.type) ? 'competition' : 'training';
}

/**
 * Neue Sport-Woche + Tagesdauern: Tage, deren Sport-Status sich ändert (neu/weg,
 * Spiel ↔ Training), verlieren ihre gespeicherte Dauer — weekPlanDefaults belegt
 * sie dann neu (30 Min. an Sport-Tagen, sonst global).
 */
function withSchedule(s: OnboardingState, weekly: OnboardingState['weekly_schedule']): Patch {
    const before = s.weekly_schedule?.sessions ?? [];
    const durations = s.preferred_day_durations;
    if (!durations) return { weekly_schedule: weekly };
    const kept = durations.filter((d) => sportStatusOf(before, d.day_of_week) === sportStatusOf(weekly.sessions, d.day_of_week));
    return { weekly_schedule: weekly, preferred_day_durations: kept.length > 0 ? kept : null };
}

/** Woche aus Trainings- und Spieltagen; ein Tag ist nie beides (Spiel gewinnt). */
function scheduleOf(s: OnboardingState, training: number[], games: number[]): Patch {
    const gameSet = new Set(games);
    const trainingOnly = [...new Set(training)].filter((d) => !gameSet.has(d));
    return withSchedule(s, buildWeeklySchedule([...trainingOnly, ...gameSet], [...gameSet], s.weekly_schedule?.sessions));
}

/** Phase bzw. Wettkampf-Datum; außerhalb der laufenden Saison gibt es keine Spieltage mehr. */
export function writePhase(
    s: OnboardingState,
    a: { kind: 'season'; phase: SeasonPhase } | { kind: 'competition'; date: string | null },
): Patch {
    const patch: Patch = a.kind === 'season'
        ? { season_phase: a.phase, competition_date: null }
        : { season_phase: null, competition_date: a.date };
    const keepsGames = a.kind === 'season' && a.phase === 'in_season';
    if (keepsGames || gameDaysOf(s).length === 0) return patch;
    return { ...patch, ...scheduleOf(s, trainingDaysOf(s), []) };
}

/** Spieltage (nur Saison-Sport in der Saison); ein Trainingstag am selben Tag wird zum Spieltag. */
export function writeGameDays(s: OnboardingState, a: { days: number[] }): Patch {
    return scheduleOf(s, trainingDaysOf(s), a.days);
}

/**
 * Trainingstage (Typ team_training). Spieltage bleiben nur bei Saison-Sport in
 * der Saison erhalten; ein schon als Spiel markierter Tag wird nie zusätzlich Training.
 */
export function writeSportDays(s: OnboardingState, a: { days: number[] }): Patch {
    const games = asksGameDays(s) ? gameDaysOf(s) : [];
    return scheduleOf(s, a.days, games);
}

/** Intensität je Trainingstag (1–10); Spiele/Wettkämpfe behalten ihren Wert (Default 6). */
export function writeSportIntensities(s: OnboardingState, a: { intensities: Record<number, number> }): Patch {
    const sessions = (s.weekly_schedule?.sessions ?? []).map((x) => {
        const v = a.intensities[x.day_of_week];
        return x.type === 'team_training' && typeof v === 'number' ? { ...x, intensity: clampIntensity(v) } : x;
    });
    return { weekly_schedule: { sessions, notes: s.weekly_schedule?.notes ?? null } };
}

// ── Kapitel 2 ────────────────────────────────────────────────────────────

/** Bisherige Anker-Antworten aus den Scores zurückgewinnen (Erfahrungswerte 25/45/60 ≠ Anker). */
export function levelAnswersOf(levels: CategoryLevel[]): Record<string, LevelAnswer> {
    const answers: Record<string, LevelAnswer> = {};
    for (const l of levels) {
        if (!l.slug) continue;
        const i = (ANCHOR_SCORES as readonly number[]).indexOf(l.score);
        answers[l.slug] = i >= 0 ? i : 'unknown';
    }
    return answers;
}

/** Erfahrung; baut die Kategorie-Scores neu, damit „Weiß ich nicht“/Ungefragtes dem Wert folgt. */
export function writeExperience(
    s: OnboardingState,
    a: { experience: Experience; categories: CategoryRef[] },
): Patch {
    const patch: Patch = { training_experience: a.experience };
    if (a.categories.length > 0) {
        patch.categoryLevels = buildCategoryLevels(a.categories, levelAnswersOf(s.categoryLevels), a.experience);
    }
    return patch;
}

/** Eine Kategorie beantwortet → categoryLevels für ALLE aktiven Kategorien neu (bestehendes Format). */
export function writeLevel(
    s: OnboardingState,
    a: { slug: string; answer: LevelAnswer; categories: CategoryRef[] },
): Patch {
    const answers = { ...levelAnswersOf(s.categoryLevels), [a.slug]: a.answer };
    return { categoryLevels: buildCategoryLevels(a.categories, answers, s.training_experience) };
}

export function writePillars(_s: OnboardingState, a: { levels: PillarLevel[] }): Patch {
    return { pillarLevels: a.levels };
}

/** Selbst angepasste Stufen (Stepper im Dock) — wie pillar-stepper-step ins Budget normalisiert. */
export function writePillarsEdit(_s: OnboardingState, a: { levels: PillarLevel[]; budget: number }): Patch {
    return { pillarLevels: normalizeToBudget(a.levels, a.budget) };
}

export function writeSprintClub(_s: OnboardingState, a: { covered: boolean }): Patch {
    return { sprints_covered_by_club: a.covered, sprintClubAnswered: true };
}

export function writeSprintDistance(_s: OnboardingState, a: { distance: SprintDistance }): Patch {
    return { sprint_distance: a.distance };
}

/**
 * Orte; Tages- und Geräte-Zuordnungen zu abgewählten Orten fallen weg (bei ≤ 1
 * Ort gibt es keine — wie im klassischen Flow, der die Zuordnung dann überspringt).
 */
export function writeEnvironments(
    s: OnboardingState,
    a: { environments: { id: string; slug: string }[] },
): Patch {
    const ids = a.environments.map((e) => e.id);
    const keep = new Set(ids);
    const multi = ids.length > 1;
    return {
        environmentIds: ids,
        environmentSlugs: a.environments.map((e) => e.slug),
        dayEnvironments: multi ? s.dayEnvironments.filter((d) => keep.has(d.environment_id)) : [],
        equipmentEnvironments: multi ? s.equipmentEnvironments.filter((m) => keep.has(m.environment_id)) : [],
    };
}

/**
 * Vorauswahl im Geräte-Raster eines Orts: bei mehreren Orten die bisherige
 * Zuordnung zu genau diesem Ort, sonst wie der klassische equipment-step die
 * Geräte des Orts minus der Abwahl-Liste. Mit `standard` (Stufen, 18.12.) nur
 * Standard-Geräte plus schon gewählte Extras.
 */
export function envEquipmentPrefill(s: OnboardingState, environmentId: string, available: string[], standard?: Set<string>): string[] {
    if (s.environmentIds.length > 1) {
        const mapped = new Set(s.equipmentEnvironments
            .filter((m) => m.environment_id === environmentId)
            .map((m) => m.equipment_id));
        if (mapped.size > 0) return available.filter((id) => mapped.has(id));
    }
    const deselected = new Set(s.deselectedEquipmentIds);
    const chosen = new Set(s.equipmentIds);
    return available.filter((id) => !deselected.has(id) && (!standard || standard.has(id) || chosen.has(id)));
}

/**
 * Equipment eines Orts (Gym „Passt“ = alles, sonst das Raster). Ergebnis im
 * Format des klassischen Flows: equipmentIds = Vereinigung über die Orte,
 * deselectedEquipmentIds = an keinem Ort gewählt, equipmentEnvironments = jedes
 * gewählte Gerät an genau den Orten, an denen der Nutzer es hat (explizit statt
 * Default-Zuordnung; bei ≤ 1 Ort leer wie klassisch).
 */
export function writeEnvEquipment(
    s: OnboardingState,
    a: { environmentId: string; available: string[]; selected: string[] },
): Patch {
    const available = new Set(a.available);
    const selected = [...new Set(a.selected.filter((id) => available.has(id)))];
    const notSelectedHere = a.available.filter((id) => !selected.includes(id));

    if (s.environmentIds.length <= 1) {
        return {
            equipmentIds: selected,
            deselectedEquipmentIds: notSelectedHere,
            equipmentEnvironments: [],
        };
    }

    const envs = new Set(s.environmentIds);
    const mappings: EquipmentEnvironment[] = [
        ...s.equipmentEnvironments.filter((m) => envs.has(m.environment_id) && m.environment_id !== a.environmentId),
        ...selected.map((equipment_id) => ({ equipment_id, environment_id: a.environmentId })),
    ];
    const equipmentIds = [...new Set(mappings.map((m) => m.equipment_id))];
    const owned = new Set(equipmentIds);
    const deselected = new Set([
        ...s.deselectedEquipmentIds.filter((id) => !available.has(id)),
        ...notSelectedHere,
    ]);
    return {
        equipmentIds,
        deselectedEquipmentIds: [...deselected].filter((id) => !owned.has(id)),
        equipmentEnvironments: mappings,
    };
}

export function writeWorkoutDays(s: OnboardingState, a: { days: number[] }): Patch {
    const days = [...new Set(a.days)].sort((x, y) => x - y);
    const keep = new Set(days);
    return {
        preferred_workout_days: days,
        dayEnvironments: s.dayEnvironments.filter((d) => keep.has(d.day_of_week)),
        preferred_day_durations: s.preferred_day_durations
            ? s.preferred_day_durations.filter((d) => keep.has(d.day_of_week))
            : null,
    };
}

/** Globaler Fallback wie workout-prefs-step: gesetzter Wert, sonst '60min'. */
const DEFAULT_SESSION_DURATION: SessionDuration = '60min';
/** Kurze Einheit an Tagen mit Vereinstraining/Spiel. */
export const SPORT_DAY_MINUTES: DurationMinutes = 30;

function minutesOf(d: SessionDuration): DurationMinutes {
    return Number(d.replace('min', '')) as DurationMinutes;
}

export type WeekPlanDay = { day: number; minutes: DurationMinutes; environmentId: string | null };

/**
 * Vorbelegung des Wochenplans je Athletik-Tag: gespeicherte Dauer/Ort, sonst
 * 30 Min. an Tagen mit Sport-Termin und die globale Dauer (60) an allen anderen.
 * Ort nur bei mehreren Orten; ohne gespeicherte Wahl ist der am besten
 * ausgestattete Ort vorausgewählt (18.12., lib/day-environments).
 */
export function weekPlanDefaults(s: OnboardingState): WeekPlanDay[] {
    const sportDays = new Set((s.weekly_schedule?.sessions ?? []).map((x) => x.day_of_week));
    const fallback = minutesOf(s.preferred_session_duration ?? DEFAULT_SESSION_DURATION);
    const multi = s.environmentIds.length > 1;
    const preferredEnv = preferredEnvironmentId(envRefs(s.environmentIds, s.environmentSlugs));
    return [...(s.preferred_workout_days ?? [])].sort((a, b) => a - b).map((day) => {
        const stored = s.preferred_day_durations?.find((d) => d.day_of_week === day)?.minutes;
        const env = multi
            ? s.dayEnvironments.find((d) => d.day_of_week === day && s.environmentIds.includes(d.environment_id))?.environment_id ?? preferredEnv
            : null;
        return {
            day,
            minutes: (stored as DurationMinutes | undefined) ?? (sportDays.has(day) ? SPORT_DAY_MINUTES : fallback),
            environmentId: env,
        };
    });
}

/**
 * Wochenplan (Dauer + Ort je Tag, wie training-day-editor): Dauer pro gewähltem
 * Tag explizit in preferred_day_durations; preferred_session_duration bleibt der
 * globale Fallback wie im workout-prefs-step ('60min', falls noch leer).
 */
export function writeWeekPlan(s: OnboardingState, a: { days: WeekPlanDay[] }): Patch {
    const chosen = new Set(s.preferred_workout_days ?? []);
    const envs = new Set(s.environmentIds);
    const days = a.days.filter((d) => chosen.has(d.day)).sort((x, y) => x.day - y.day);
    return {
        preferred_session_duration: s.preferred_session_duration ?? DEFAULT_SESSION_DURATION,
        preferred_day_durations: days.length > 0 ? days.map((d) => ({ day_of_week: d.day, minutes: d.minutes })) : null,
        dayEnvironments: envs.size > 1
            ? days
                .filter((d) => d.environmentId && envs.has(d.environmentId))
                .map((d) => ({ day_of_week: d.day, environment_id: d.environmentId! }))
            : [],
    };
}

/** null = „Nein, alles gut“. */
export function writeInjuries(_s: OnboardingState, a: { text: string | null }): Patch {
    return { schedule_notes: a.text?.trim() || null };
}

// ── Kapitel 3 ────────────────────────────────────────────────────────────

export function writeGender(_s: OnboardingState, a: { gender: Gender }): Patch {
    return { gender: a.gender };
}

export function writeAttribution(_s: OnboardingState, a: { source: string }): Patch {
    return { attribution_source: a.source };
}

// ── Kapitel 4 ────────────────────────────────────────────────────────────

/** Geburtsdatum als ISO; ungültig oder unter 13 → kein Patch (wie BirthdayStep). */
export function writeBirthDate(_s: OnboardingState, a: BirthParts, now: Date = new Date()): Patch {
    if (birthDateError(a, now)) return {};
    return { birth_date: toIsoDate(a) };
}

/** cm direkt (auch bei imperial, wenn die ft/in-Räder unberührt blieben) oder ft/in. */
export type HeightAnswer = { system: UnitSystem; cm: number } | { system: 'imperial'; ft: number; inch: number };
export type WeightAnswer = { system: 'metric'; kg: number } | { system: 'imperial'; lb: number };

/** Größe immer in cm gespeichert; das gewählte System wird zur Anzeige-Präferenz. */
export function writeHeight(_s: OnboardingState, a: HeightAnswer): Patch {
    return {
        height_in_cm: 'cm' in a ? a.cm : ftInToCm(a.ft, a.inch),
        unit_system: a.system,
    };
}

/** Gewicht immer in kg gespeichert; das gewählte System wird zur Anzeige-Präferenz. */
export function writeWeight(_s: OnboardingState, a: WeightAnswer): Patch {
    return {
        weight_in_kg: a.system === 'metric' ? a.kg : lbToKg(a.lb),
        unit_system: a.system,
    };
}
