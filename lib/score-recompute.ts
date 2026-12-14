import { ageAt, calculateAssessmentScore } from '@/lib/score-calculators/assessment-score';
import { rstLevelFromSummary } from '@/lib/score-calculators/conditioning';

// Neuberechnung gespeicherter Assessment-Scores nach der Norm-Kalibrierung vom
// 14.12. (scripts/recompute-assessment-scores.ts). Reine Planung — die IO macht
// das Skript. Nur Tests, deren Formel sich geändert hat; alle anderen bleiben,
// damit das (heutige statt damalige) Körpergewicht möglichst wenig verschiebt.

export const RECOMPUTED_SLUGS = new Set([
    'romanian_deadlift_1rm', 'weighted_pullups_1rm',
    'vertical_jump', 'broad_jump', 'box_jump',
    'sprint_10m', 'sprint_30m', 'sprint_10m_flying',
    'agility_505', 'pro_agility_shuttle_test', 'hexagon_test',
    'repeated_sprint_test',
]);

export type ScoreRow = {
    entryId: string;
    userId: string;
    categoryId: string;
    assessmentId: string;
    slug: string;
    value: number;
    oldScore: number;
    sourceType: 'assessment' | 'derived';
    completedAt: string;
    /** Ausgemusterte Tests (14.12.) zählen nicht mehr zum Level */
    assessmentActive: boolean;
    /** Nur RST: Durchschnittszeit aus dem Zwilling-Eintrag rst_mean_time */
    rstMeanTime: number | null;
    gender: 'male' | 'female' | null;
    weightKg: number | null;
    heightCm: number | null;
    birthDate: string | null;
};

export type ScoreChange = { entryId: string; userId: string; slug: string; oldScore: number; newScore: number };
export type LevelChange = { userId: string; categoryId: string; oldLevel: number | null; newLevel: number };

/** Neuer Score für eine Zeile; null = nicht berechenbar (Profil unvollständig, RST ohne Durchschnittszeit). */
export function recomputeScore(row: ScoreRow): number | null {
    if (!row.gender || !row.birthDate || !row.weightKg || !row.heightCm) return null;
    const asOf = new Date(row.completedAt);
    if (row.slug === 'repeated_sprint_test') {
        if (row.rstMeanTime == null) return null;
        return rstLevelFromSummary(row.value, row.rstMeanTime, ageAt(row.birthDate, asOf), row.gender);
    }
    return calculateAssessmentScore(row.slug, row.value, {
        gender: row.gender,
        weight_kg: row.weightKg,
        height_cm: row.heightCm,
        birth_date: row.birthDate,
    }, asOf);
}

export function planScoreChanges(rows: ScoreRow[]): { changes: ScoreChange[]; skipped: ScoreRow[] } {
    const changes: ScoreChange[] = [];
    const skipped: ScoreRow[] = [];
    for (const row of rows) {
        if (!RECOMPUTED_SLUGS.has(row.slug)) continue;
        const next = recomputeScore(row);
        if (next == null) { skipped.push(row); continue; }
        if (next !== row.oldScore) {
            changes.push({ entryId: row.entryId, userId: row.userId, slug: row.slug, oldScore: row.oldScore, newScore: next });
        }
    }
    return { changes, skipped };
}

/**
 * Kategorie-Level wie use-complete-assessment: Durchschnitt des jeweils
 * letzten Scores pro aktivem Assessment, nur source_type 'assessment'. Nur für
 * (User, Kategorie)-Paare mit geänderten Scores.
 */
export function planLevelChanges(
    allRows: ScoreRow[],
    changes: ScoreChange[],
    currentLevels: Map<string, number>,
): LevelChange[] {
    const newScore = new Map(changes.map((c) => [c.entryId, c.newScore]));
    // Betroffen: geänderte Scores oder Ergebnisse in ausgemusterten Tests (Level ohne sie neu mitteln)
    const touched = new Set(
        allRows.filter((r) => newScore.has(r.entryId) || !r.assessmentActive).map((r) => `${r.userId}|${r.categoryId}`),
    );
    const latest = new Map<string, Map<string, { score: number; completedAt: string }>>();
    for (const r of allRows) {
        const key = `${r.userId}|${r.categoryId}`;
        if (!touched.has(key) || r.sourceType !== 'assessment' || !r.assessmentActive) continue;
        const perAssessment = latest.get(key) ?? new Map();
        const prev = perAssessment.get(r.assessmentId);
        if (!prev || r.completedAt > prev.completedAt) {
            perAssessment.set(r.assessmentId, { score: newScore.get(r.entryId) ?? r.oldScore, completedAt: r.completedAt });
        }
        latest.set(key, perAssessment);
    }
    const result: LevelChange[] = [];
    for (const [key, perAssessment] of latest) {
        const scores = [...perAssessment.values()].map((v) => v.score);
        if (scores.length === 0) continue;
        const level = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
        const old = currentLevels.get(key) ?? null;
        if (old !== level) {
            const [userId, categoryId] = key.split('|');
            result.push({ userId, categoryId, oldLevel: old, newLevel: level });
        }
    }
    return result;
}
