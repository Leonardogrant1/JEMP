import { getSportKind } from "@/constants/sports";
import { WeeklyScheduleSession } from "@/types/user-data";

const PLAN_FEATURES = [
    'plan.feature_weekly_plan',
    'plan.feature_exercises',
    'plan.feature_assessments',
    'plan.feature_tracking',
] as const;

function computeProgress(status: string, phaseDetail: string | null): number {
    if (status === 'completed') return 1;
    if (status === 'fetching_data') return 0.08;
    if (status === 'planning_week') return 0.22;
    if (status === 'generating_session') {
        if (phaseDetail) {
            const [cur, tot] = phaseDetail.split('/').map(Number);
            if (tot > 0) return 0.25 + (cur / tot) * 0.60;
        }
        return 0.28;
    }
    if (status === 'saving') return 0.90;
    return 0;
}

function getStageLabel(t: (k: string, opts?: any) => string, status: string, phaseDetail: string | null): string {
    if (status === 'completed') return t('planGeneration.completed_label');
    if (status === 'fetching_data') return t('planGeneration.fetching_data');
    if (status === 'planning_week') return t('planGeneration.planning_week');
    if (status === 'generating_session' && phaseDetail) {
        const [cur, tot] = phaseDetail.split('/').map(Number);
        return t('planGeneration.generating_session', { current: cur, total: tot });
    }
    if (status === 'saving') return t('planGeneration.saving');
    return t('planGeneration.title');
}

function getSessionTypes(sportSlug: string | null | undefined): { key: WeeklyScheduleSession['type']; labelKey: string }[] {
    const kind = getSportKind(sportSlug);
    // Individualsport: „Wettkampf" und „Turnier" wären dieselbe Sache —
    // eine Option reicht (gespeichert weiterhin als 'game')
    if (kind === 'individual') {
        return [
            { key: 'team_training', labelKey: 'onboarding.weekly_schedule_type_training' },
            { key: 'game', labelKey: 'onboarding.weekly_schedule_type_competition' },
        ];
    }
    return [
        { key: 'team_training', labelKey: 'onboarding.weekly_schedule_type_training' },
        { key: 'game', labelKey: kind === 'combat' ? 'onboarding.weekly_schedule_type_fight' : 'onboarding.weekly_schedule_type_game' },
        { key: 'tournament', labelKey: 'onboarding.weekly_schedule_type_tournament' },
    ];
}

// ── Lade-Ansicht (Task 24): Mindestdauer und Schritte ─────────────────────
// v3 baut den Plan in unter einer Sekunde. Damit der Plan nicht beliebig
// wirkt, bleibt die Ansicht nach einem in dieser App-Sitzung gestarteten Job
// mindestens MIN_GENERATION_VIEW_MS stehen und hakt die Schritte im Takt ab.
// Längere Jobs (v2 mit KI) folgen wie bisher dem echten Status.

const MIN_GENERATION_VIEW_MS = 7000;
const GENERATION_STEP_MS = 1500;
const GENERATION_STEP_COUNT = 4;

// Backend-Status → Index des aktiven Schritts (Reihenfolge wie PHASES im Screen)
const STATUS_STEP_INDEX: Record<string, number> = {
    fetching_data: 0,
    planning_week: 1,
    generating_session: 2,
    saving: 3,
};

type GenerationViewInput = {
    status: string | null | undefined;
    /** Lokaler Startzeitpunkt (ms), nur für in dieser App-Sitzung gestartete Jobs */
    startedAt: number | null;
    now: number;
};

/**
 * Wie viele Schritte abgehakt sind und ob die Ansicht schließen darf.
 * Ohne startedAt (Wiedereintritt/Rehydrate) gilt allein der echte Status.
 * Der letzte Schritt wird nur bei completed abgehakt; error stoppt nichts,
 * den Fehlerzustand zeigt der Store sofort.
 */
function generationViewState({ status, startedAt, now }: GenerationViewInput): { doneSteps: number; finished: boolean } {
    const completed = status === 'completed';
    const realIndex = STATUS_STEP_INDEX[status ?? ''] ?? 0;
    if (startedAt == null) {
        return { doneSteps: completed ? GENERATION_STEP_COUNT : realIndex, finished: completed };
    }
    const elapsed = Math.max(0, now - startedAt);
    const timed = Math.floor(elapsed / GENERATION_STEP_MS);
    if (completed) {
        return {
            doneSteps: Math.min(GENERATION_STEP_COUNT, timed),
            finished: elapsed >= MIN_GENERATION_VIEW_MS,
        };
    }
    // Läuft noch: nie schneller als der Takt, nie weiter als der echte Status
    // (bei error bleibt der Takt-Stand stehen, an dem der Fehler kam)
    const cap = status === 'error' ? GENERATION_STEP_COUNT - 1 : realIndex;
    return { doneSteps: Math.min(GENERATION_STEP_COUNT - 1, timed, cap), finished: false };
}

/** Restzeit (ms), bis eine completed-Ansicht schließen darf; 0 = sofort. */
function generationHoldRemaining(startedAt: number | null, now: number): number {
    if (startedAt == null) return 0;
    return Math.max(0, startedAt + MIN_GENERATION_VIEW_MS - now);
}

// ── Plan-Zusammenfassung für die Schritt-Texte (nur v3) ───────────────────

type PlanSummaryRow = {
    week_index: number | null;
    block_slug: string | null;
    exercise_id: string;
};

type PlanGenerationSummary = {
    /** Unterschiedliche Übungen in den Vorlagen von Woche 1 */
    weekOneCount: number;
    /** Übungen in Woche 3, die in Woche 1 nicht vorkommen */
    newInWeekThreeCount: number;
    /** Bis zu zwei häufigste Trainingsblöcke aus Woche 1 (Block-Slugs) */
    focusBlocks: string[];
};

// Rahmen-Blöcke stehen in jeder Einheit — als Schwerpunkt sagen sie nichts
const NON_FOCUS_BLOCKS = new Set(['warmup', 'cooldown', 'mobility', 'optional']);

function summarizePlanRows(rows: PlanSummaryRow[], maxFocus = 2): PlanGenerationSummary {
    const weekOne = new Set<string>();
    const weekThree = new Set<string>();
    const blockCounts = new Map<string, number>();
    for (const row of rows) {
        const week = row.week_index ?? 1;
        if (week === 1) {
            weekOne.add(row.exercise_id);
            if (row.block_slug && !NON_FOCUS_BLOCKS.has(row.block_slug)) {
                blockCounts.set(row.block_slug, (blockCounts.get(row.block_slug) ?? 0) + 1);
            }
        } else if (week === 3) {
            weekThree.add(row.exercise_id);
        }
    }
    let newInWeekThreeCount = 0;
    for (const id of weekThree) if (!weekOne.has(id)) newInWeekThreeCount++;
    // Gleichstand: zuerst gesehener Block gewinnt (Map behält die Einfügereihenfolge)
    const focusBlocks = [...blockCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, maxFocus)
        .map(([slug]) => slug);
    return { weekOneCount: weekOne.size, newInWeekThreeCount, focusBlocks };
}

/**
 * Welche Schritt-Texte die Ansicht zeigt:
 * - 'v3': echte Zahlen aus dem gespeicherten v3-Plan
 * - 'v3_pending': v3-Profil, Plan noch nicht gelesen → neutrale Platzhalter
 * - 'legacy': v2, Altplan oder Daten fehlen → bisherige Phasen-Texte
 */
function generationStepMode(input: {
    profileVersion: string | null | undefined;
    /** Plan fertig gelesen (auch bei Lesefehler) — erst nach completed möglich */
    planLoaded: boolean;
    planVersion: string | null | undefined;
    summary: PlanGenerationSummary | null | undefined;
}): 'v3' | 'v3_pending' | 'legacy' {
    if (input.planVersion === 'v3' && input.summary && input.summary.weekOneCount > 0) return 'v3';
    if (input.profileVersion !== 'v3') return 'legacy';
    // Kam der Plan nicht als v3 zurück (oder ohne Daten), fallen die
    // Platzhalter auf die bisherigen Phasen-Texte zurück
    if (input.planLoaded) return 'legacy';
    return 'v3_pending';
}

export {
    computeProgress, GENERATION_STEP_COUNT, GENERATION_STEP_MS, generationHoldRemaining, generationStepMode,
    generationViewState, getSessionTypes, getStageLabel, MIN_GENERATION_VIEW_MS, PLAN_FEATURES, summarizePlanRows
};
export type { PlanGenerationSummary, PlanSummaryRow };

