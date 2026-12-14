// Geburtsdatum aus drei Rädern (Tag/Monat/Jahr) — geteilt von BirthdayStep
// (klassisch) und dem birthday-Knoten im Chat. Gespeichert wird ISO (YYYY-MM-DD).

export const BIRTH_MIN_YEAR = 1950;
export const BIRTH_MIN_AGE = 13;
export const DEFAULT_BIRTH_PARTS = { day: 15, month: 6, year: 2000 } as const;

export type BirthParts = { day: number; month: number; year: number };

export function birthMaxYear(now: Date = new Date()): number {
    return now.getFullYear();
}

/** Echter Kalendertag (kein 31.02.). */
export function isValidDate(day: number, month: number, year: number): boolean {
    const date = new Date(year, month - 1, day);
    return (
        date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
    );
}

export function isAtLeast13(day: number, month: number, year: number, now: Date = new Date()): boolean {
    const birth = new Date(year, month - 1, day);
    const cutoff = new Date(now);
    cutoff.setFullYear(cutoff.getFullYear() - BIRTH_MIN_AGE);
    return birth <= cutoff;
}

/** null = gültig; sonst der Grund, warum es nicht weitergeht. */
export function birthDateError(p: BirthParts, now: Date = new Date()): 'invalid' | 'too_young' | null {
    if (!isValidDate(p.day, p.month, p.year)) return 'invalid';
    if (!isAtLeast13(p.day, p.month, p.year, now)) return 'too_young';
    return null;
}

export function toIsoDate(p: BirthParts): string {
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Gespeichertes ISO-Datum → Räder; ohne Wert die Defaults 15.06.2000. */
export function birthPartsFromIso(iso: string | null | undefined): BirthParts {
    if (!iso) return { ...DEFAULT_BIRTH_PARTS };
    const [year, month, day] = iso.split('-').map((v) => parseInt(v, 10));
    return { day, month, year };
}

/** Alter in ganzen Jahren am Stichtag `now`. */
export function ageOn(p: BirthParts, now: Date = new Date()): number {
    let age = now.getFullYear() - p.year;
    if (now < new Date(now.getFullYear(), p.month - 1, p.day)) age--;
    return age;
}
