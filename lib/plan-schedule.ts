// Termine einer Plan-Vorlage — Spiegel von externals/jemp-temporal-worker/src/
// activities/save-plan.ts (computePlanDates, getScheduledDates,
// getScheduledDatesForWeek, hasWeekTemplates-Umschaltung). Beide synchron halten,
// wenn sich das Planungsfenster ändert. Genutzt vom Creator-Tool „Plan Reset".

export function computePlanDates(now: Date = new Date()) {
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const jsDow = today.getUTCDay();
    const todayDow = jsDow === 0 ? 7 : jsDow;
    const currentMonday = new Date(today);
    currentMonday.setUTCDate(today.getUTCDate() - (todayDow - 1));
    const nextMonday = new Date(currentMonday);
    nextMonday.setUTCDate(currentMonday.getUTCDate() + 7);
    const endDate = new Date(nextMonday);
    endDate.setUTCDate(nextMonday.getUTCDate() + 27);
    return { today, todayDow, currentMonday, nextMonday, endDate };
}

/** v2/Altplan: eine Vorlage für Restwoche + 4 Wochen. */
export function getScheduledDates(sessionDow: number, todayDow: number, currentMonday: Date, nextMonday: Date): Date[] {
    const dates: Date[] = [];
    if (sessionDow >= todayDow) {
        const d = new Date(currentMonday);
        d.setUTCDate(currentMonday.getUTCDate() + sessionDow - 1);
        dates.push(d);
    }
    for (let week = 0; week < 4; week++) {
        const d = new Date(nextMonday);
        d.setUTCDate(nextMonday.getUTCDate() + week * 7 + sessionDow - 1);
        dates.push(d);
    }
    return dates;
}

/** v3 (Spec §6): je Woche eine Vorlage. Woche 1 deckt die Restwoche vor dem
 *  Planstart mit ab, Woche w liegt auf nextMonday + (w−1)·7. */
export function getScheduledDatesForWeek(
    sessionDow: number, weekIndex: number, todayDow: number, currentMonday: Date, nextMonday: Date,
): Date[] {
    const dates: Date[] = [];
    if (weekIndex === 1 && sessionDow >= todayDow) {
        const d = new Date(currentMonday);
        d.setUTCDate(currentMonday.getUTCDate() + sessionDow - 1);
        dates.push(d);
    }
    const d = new Date(nextMonday);
    d.setUTCDate(nextMonday.getUTCDate() + (weekIndex - 1) * 7 + sessionDow - 1);
    dates.push(d);
    return dates;
}

export type ScheduleTemplate = { id: string; day_of_week: number; week_index?: number | null };

/** Termine je Vorlage wie in savePlan: Wochen-Vorlagen (v3) nur, wenn es
 *  Vorlagen jenseits von Woche 1 gibt — sonst trägt jede Vorlage alle Wochen. */
export function scheduledDatesByTemplate<T extends ScheduleTemplate>(
    templates: T[], dates: { todayDow: number; currentMonday: Date; nextMonday: Date },
): Array<{ template: T; date: Date }> {
    const hasWeekTemplates = templates.some((t) => (t.week_index ?? 1) > 1);
    return templates.flatMap((template) =>
        (hasWeekTemplates
            ? getScheduledDatesForWeek(template.day_of_week, template.week_index ?? 1, dates.todayDow, dates.currentMonday, dates.nextMonday)
            : getScheduledDates(template.day_of_week, dates.todayDow, dates.currentMonday, dates.nextMonday)
        ).map((date) => ({ template, date })));
}
