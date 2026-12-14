import type { CategoryLevel } from '@/stores/onboarding-store';

export type Experience = 'beginner' | 'intermediate' | 'experienced';

export const ANCHOR_SCORES = [15, 35, 55, 75, 90] as const;

const UNKNOWN_SCORES: Record<Experience, number> = { beginner: 25, intermediate: 45, experienced: 60 };

/** Score für "Weiß ich nicht" und nicht abgefragte Kategorien. */
export function unknownScore(experience: Experience | null): number {
    return experience ? UNKNOWN_SCORES[experience] : 45;
}

export function buildCategoryLevels(
    categories: { id: string; slug: string }[],
    answers: Record<string, number | 'unknown'>,
    experience: Experience | null,
): CategoryLevel[] {
    return categories.map((c) => {
        const a = answers[c.slug];
        const score = typeof a === 'number' && a >= 0 && a < ANCHOR_SCORES.length
            ? ANCHOR_SCORES[a]
            : unknownScore(experience);
        return { categoryId: c.id, slug: c.slug, score };
    });
}
