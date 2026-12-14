// Texte der Nutzer-Blasen für die Picker-Knoten (Schwerpunkte, Geburtstag)
import type { BirthParts } from '@/lib/birth-date';
import type { PillarLevel } from '@/lib/pillar-budget';

/** „Kraft ●●○ · Sprungkraft ●●●“ — Stufe 1–3 als Punkte. */
export function pillarSummary(levels: PillarLevel[], labelOf: (slug: string) => string): string {
    return levels
        .map((l) => `${labelOf(l.slug)} ${'●'.repeat(l.level)}${'○'.repeat(3 - l.level)}`)
        .join(' · ');
}

/** Lokalisiertes Datum mit ausgeschriebenem Monat: „15. Juni 2000“ / „June 15, 2000“. */
export function formatBirthDate(p: BirthParts, locale: string): string {
    return new Date(p.year, p.month - 1, p.day).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}
