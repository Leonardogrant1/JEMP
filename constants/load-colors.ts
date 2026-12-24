import { GradientMid } from '@/constants/theme';

export const LOAD_COLORS = {
    low: '#22c55e',
    medium: GradientMid,
    high: '#f97316',
} as const;

/** Farbe einer Sport-Tag-Intensität (1–10), Ampel passend zu den Hints: bis 4 locker, 5–7 moderat, ab 8 hart. */
export function intensityColor(value: number): string {
    if (value <= 4) return LOAD_COLORS.low;
    if (value <= 7) return LOAD_COLORS.medium;
    return LOAD_COLORS.high;
}
