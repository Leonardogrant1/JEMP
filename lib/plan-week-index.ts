// v3-Pläne haben vier Wochen-Vorlagen (workout_plan_sessions.week_index 1–4,
// Spec 2026-12-15 §6). save-plan legt Woche w auf den Montag nach dem Planstart
// + (w−1)·7 Tage; die Restwoche vor diesem Montag gehört zu Woche 1. Altpläne
// (v2) haben nur week_index 1 bzw. null — für sie ändert sich nichts.

const DAY_MS = 86_400_000;

export type WeekIndex = 1 | 2 | 3 | 4;

/** Kalendertag als UTC-Tageszahl — date zählt mit seinem lokalen Datum. */
function localDayNumber(date: Date): number {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

/** Plan-Woche (1–4) eines Tages; planStartDate im Format YYYY-MM-DD. */
export function weekIndexFor(date: Date, planStartDate: string): WeekIndex {
    const [y, m, d] = planStartDate.split('-').map(Number);
    const start = Date.UTC(y, m - 1, d) / DAY_MS;
    const startOffset = (new Date(start * DAY_MS).getUTCDay() + 6) % 7; // 0 = Montag
    const nextMonday = start - startOffset + 7;
    const diff = localDayNumber(date) - nextMonday;
    if (diff < 0) return 1;
    return Math.min(4, Math.floor(diff / 7) + 1) as WeekIndex;
}

/** Vorlagen einer Plan-Woche; ohne passende (Altplan) die von Woche 1 bzw. ohne week_index. */
export function templatesForWeek<T extends { week_index?: number | null }>(templates: T[], weekIndex: number): T[] {
    const own = templates.filter((t) => t.week_index === weekIndex);
    if (own.length > 0) return own;
    return templates.filter((t) => t.week_index == null || t.week_index === 1);
}
