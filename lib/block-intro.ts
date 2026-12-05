// Block-Einführung: beim allerersten Erreichen eines Blocks erklärt ein
// Modal, worum es in diesem Block geht. Pure — welcher Block welche Einführung
// bekommt.

export type BlockIntroKey =
    | 'warmup' | 'strength' | 'hypertrophy' | 'plyo_lower' | 'plyo_upper'
    | 'sprint' | 'cod' | 'conditioning' | 'mobility'
    | 'accessory' | 'core' | 'optional' | 'cooldown';

const BY_CATEGORY: Record<string, BlockIntroKey> = {
    strength: 'strength',
    lower_body_plyometrics: 'plyo_lower',
    upper_body_plyometrics: 'plyo_upper',
    sprints: 'sprint',
    cod: 'cod',
    conditioning: 'conditioning',
    mobility: 'mobility',
};

/**
 * Einführung für einen Block; null nur für Blocktypen ohne eigene Erklärung.
 * Kraftblöcke erklären je nach Fokus des Plans Kraft oder Muskelaufbau. categorySlugs: Kategorien der Übungen des Blocks in Reihenfolge.
 */
export function blockIntroKey(
    blockSlug: string | null | undefined,
    categorySlugs: (string | null | undefined)[],
    hypertrophyFocus: boolean,
): BlockIntroKey | null {
    const strength = hypertrophyFocus ? 'hypertrophy' : 'strength';
    switch (blockSlug) {
        case 'lower_strength':
        case 'upper_strength':
            return strength;
        case 'plyo':
            return categorySlugs.length > 0 && categorySlugs.every(c => c === 'upper_body_plyometrics') ? 'plyo_upper' : 'plyo_lower';
        case 'sprint':
        case 'cod':
        case 'conditioning':
        case 'mobility':
        case 'warmup':
        case 'cooldown':
        case 'accessory':
        case 'core':
        case 'optional':
            return blockSlug;
        // Pläne vor Oktober 2026: der Blockname sagt nichts über den Inhalt
        case 'primary':
        case 'secondary': {
            const key = BY_CATEGORY[categorySlugs[0] ?? ''] ?? null;
            return key === 'strength' ? strength : key;
        }
        default:
            return null;
    }
}
