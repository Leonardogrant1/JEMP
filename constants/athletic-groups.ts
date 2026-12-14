import { getSportKind } from '@/constants/sports';

/** Athletische Gruppen (sports.athletic_group) — Reihenfolge wie in der Tabelle */
export type AthleticGroup =
    | 'combat_striking' | 'combat_hybrid' | 'combat_grappling'
    | 'sprint_field' | 'jump_court' | 'racket_throw' | 'general';

export const ATHLETIC_GROUPS: AthleticGroup[] = [
    'combat_striking', 'combat_hybrid', 'combat_grappling',
    'sprint_field', 'jump_court', 'racket_throw', 'general',
];

/** Fallback-Sport einer Gruppe: `group_<g>`, für general der Sport `other` */
export function fallbackSportSlug(g: AthleticGroup): string {
    return g === 'general' ? 'other' : `group_${g}`;
}

export type PhaseQuestion = 'season' | 'competition' | 'none';

/**
 * Phasen-Frage nach Sport-Art (nicht nach Gruppe): Saison-Sport (match) →
 * Off-Season/Vorbereitung/In-Season; Kampf- und Individualsport sind
 * datumsbasiert → Kampf/Wettkampf mit Datum; Gruppe general (inkl. „other“) → keine.
 */
export function phaseQuestionFor(s: { sport_slug: string | null; athletic_group: AthleticGroup | null }): PhaseQuestion {
    if (!s.athletic_group || s.athletic_group === 'general') return 'none';
    return getSportKind(s.sport_slug) === 'match' ? 'season' : 'competition';
}

/**
 * Gruppen-Fallback-Zeilen (group_*) erscheinen nie in Sport-Listen. Bewusst über
 * den Slug statt sports.is_group_fallback: die klassischen Listen dürfen nicht
 * an der Migration 20261213120000 hängen.
 */
export function isListedSport(slug: string): boolean {
    return !slug.startsWith('group_');
}
