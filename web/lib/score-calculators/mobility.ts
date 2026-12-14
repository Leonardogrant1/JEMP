import { toLevel } from './shared';

/**
 * Converts a 1–10 ease-of-movement rating to a 1–100 score.
 *
 * 1–3  = stark eingeschränkt (strongly restricted)
 * 4–6  = eingeschränkt (restricted)
 * 7–9  = gut (good)
 * 10   = voll beweglich (fully mobile)
 */
export function mobilityEaseLevel(rating: number): number {
    return Math.round(rating * 10);
}

// Knie-zur-Wand (14.12.): Abstand Großzehe–Wand in cm, kleinere Seite.
// Unter ~8 cm gilt als eingeschränkt, ab ~12 cm als gut, 15+ cm sehr beweglich.
const KNEE_TO_WALL = {
    male:   { mean: 10, std: 3 },
    female: { mean: 11, std: 3 },
};

export function kneeToWallLevel(distanceCm: number, gender: 'male' | 'female'): number {
    const { mean, std } = KNEE_TO_WALL[gender];
    return toLevel((distanceCm - mean) / std);
}
