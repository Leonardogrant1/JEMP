// Kennzahlen der Session-Zusammenfassung. Pure.

import { performedLoadUnit } from '@/helpers/format';

type SummarySet = {
    set_number: number;
    side: string | null;
    performed_reps: number | null;
    performed_load_value: number | null;
};

type SummaryBlock = {
    exercises: { target_sets: number | null; target_load_type?: string | null; performed_sets: SummarySet[] }[];
};

export type SummaryStats = {
    /** Geloggte Sätze — links und rechts einer einseitigen Übung sind EIN Satz, wie im Logger */
    sets: number;
    plannedSets: number;
    /** Übungen mit mindestens einem geloggten Satz */
    exercises: number;
    reps: number;
    volumeKg: number;
    /** Schwerster Satz über alle Übungen mit Last in kg, sonst 0 */
    topWeightKg: number;
    /** Anteil der geplanten Sätze, 0–1 */
    completion: number;
};

export function summaryStats(blocks: SummaryBlock[]): SummaryStats {
    let sets = 0, plannedSets = 0, exercises = 0, reps = 0, volumeKg = 0, topWeightKg = 0;
    for (const block of blocks) {
        for (const ex of block.exercises) {
            plannedSets += ex.target_sets ?? 0;
            if (ex.performed_sets.length === 0) continue;
            exercises++;
            sets += new Set(ex.performed_sets.map(s => s.set_number)).size;
            for (const s of ex.performed_sets) {
                reps += s.performed_reps ?? 0;
                if (s.performed_reps && s.performed_load_value) volumeKg += s.performed_reps * s.performed_load_value;
                if (performedLoadUnit(ex.target_load_type ?? null) === 'kg' && s.performed_load_value) topWeightKg = Math.max(topWeightKg, s.performed_load_value);
            }
        }
    }
    const completion = plannedSets > 0 ? Math.min(1, sets / plannedSets) : sets > 0 ? 1 : 0;
    return { sets, plannedSets, exercises, reps, volumeKg, topWeightKg, completion };
}

/**
 * Volumen ohne Tausendertrenner — „3,438 kg" liest man je nach Land als drei
 * Kilo. Ab einer Tonne in Tonnen mit einer Nachkommastelle; das Dezimalzeichen
 * richtet sich nach der App-Sprache, nicht nach der Intl-Unterstützung des Geräts.
 */
export function formatVolume(kg: number, language: string): string {
    const rounded = Math.round(kg);
    if (rounded < 1000) return `${rounded} kg`;
    const tons = (rounded / 1000).toFixed(1);
    return `${language.toLowerCase().startsWith('de') ? tons.replace('.', ',') : tons} t`;
}

export type PulseMetric = 'volume' | 'sets' | 'reps' | 'topWeight';
export const PULSE_METRICS: PulseMetric[] = ['volume', 'sets', 'reps', 'topWeight'];

export function pulseValue(stats: SummaryStats, metric: PulseMetric): number {
    if (metric === 'volume') return stats.volumeKg;
    if (metric === 'sets') return stats.sets;
    if (metric === 'reps') return stats.reps;
    return stats.topWeightKg;
}

export function formatPulse(metric: PulseMetric, value: number, language: string): string {
    if (metric === 'volume') return formatVolume(value, language);
    if (metric !== 'topWeight') return String(Math.round(value));
    const kg = String(Math.round(value * 10) / 10);
    return `${language.toLowerCase().startsWith('de') ? kg.replace('.', ',') : kg} kg`;
}
