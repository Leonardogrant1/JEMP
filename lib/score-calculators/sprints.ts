import { timeAgeFactor, toLevel } from './shared';

// Normen wörtlich aus lower-body-plyometrics.ts umgezogen (Phase 5, Spec §4.4) —
// Kontinuität: gleiche Inputs liefern exakt die alten Scores.
const NORMS = {
    // 14.12. kalibriert (score-calibration.test): Mitte = Freizeitsportler, Streuung
    // so, dass starke Amateure ~70 und Spitze ~90 erreichen. Vorher waren 10/30 m
    // zu streng (Athleten-Schnitt als Mitte) und fliegende 10 m zu nachsichtig.
    '10m_sprint': {
        male:   { mean: 1.85, std: 0.11 },
        female: { mean: 2.15, std: 0.13 },
    },
    '30m_sprint': {
        male:   { mean: 4.35, std: 0.25 },
        female: { mean: 5.00, std: 0.30 },
    },
    '10m_sprint_flying': {
        male:   { mean: 1.40, std: 0.10 },
        female: { mean: 1.60, std: 0.12 },
    },
};

export type SprintExercise = keyof typeof NORMS;

export function sprintLevel(
    timeSeconds: number,
    bodyWeight: number,
    age: number,
    gender: 'male' | 'female',
    exercise: SprintExercise,
): number {
    const ageAdjusted   = timeSeconds * timeAgeFactor(age);
    const { mean, std } = NORMS[exercise][gender];
    const z             = (mean - ageAdjusted) / std;
    return toLevel(z);
}
