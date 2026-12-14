import { ageFactor, toLevel } from './shared';

const NORMS = {
    // 14.12.: absolut in cm statt relativ zur Körpergröße — große Athleten springen
    // nicht höher, die Größen-Normierung hat sie bestraft
    vertical_jump: {
        male:   { mean: 45, std: 8 },
        female: { mean: 32, std: 6 },
    },
    // 14.12.: Streuung enger — mit 18 landeten starke Springer (2,55 m bei 1,80 m) nur bei 66
    broad_jump: {
        male:   { mean: 125, std: 14 },
        female: { mean: 110, std: 12 },
    },
    box_jump: {
        male:   { mean: 65, std: 20 },
        female: { mean: 40, std: 15 },
    },
};

const USES_HEIGHT_NORM: Record<JumpExercise, boolean> = {
    vertical_jump: false,
    broad_jump:    true, // Beinlänge zählt beim Weitsprung
    box_jump:      false, // power/technique metric — height normalization not relevant
};

export type JumpExercise = keyof typeof NORMS;

/**
 * Calculates a 1–100 level score for jump exercises.
 * @param distance    Jump height or distance in cm
 * @param bodyHeight  Athlete height in cm (only used for broad jump)
 * @param _bodyWeight Athlete weight in kg (unused since 14.12., kept for the shared signature)
 * @param age         Athlete age in years
 * @param gender      'male' | 'female'
 * @param exercise    Exercise key
 */
export function jumpLevel(
    distance: number,
    bodyHeight: number,
    _bodyWeight: number,
    age: number,
    gender: 'male' | 'female',
    exercise: JumpExercise,
): number {
    const base           = USES_HEIGHT_NORM[exercise] ? (distance / bodyHeight) * 100 : distance;
    // Keine Gewichts-Korrektur mehr (14.12.): sqrt(75/KG) hat schwere Athleten
    // für die gleiche Sprunghöhe bestraft und leichte belohnt — verkehrt herum
    // Voller Sprungkraft-Altersfaktor (Jugend-Rampe): 63 % der Testenden sind ≤18,
    // Sprunghöhe wächst von 13 bis Erwachsen um ~⅓ — der allgemeine Faktor (5 %) war zu wenig
    const ageAdjusted    = base / ageFactor(age, 'lower_body_plyometrics');

    const { mean, std } = NORMS[exercise][gender];
    const z = (ageAdjusted - mean) / std;

    return toLevel(z);
}
