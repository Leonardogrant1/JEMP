// „Dieselbe Einheit" über alle Plan-Wochen: v3-Pläne haben je Wochentag vier
// Vorlagen (workout_plan_sessions.week_index 1–4, Spec 2026-12-15 §6), jede
// datierte Session zeigt auf die Vorlage IHRER Woche. Wer „alle Termine
// dieser Einheit" meint, braucht daher alle Vorlagen des Plans mit gleichem
// Wochentag und Session-Typ. Bei Altplänen ist das genau die eine Vorlage.

export type UnitTemplate = {
    id: string;
    plan_id: string | null;
    day_of_week: number;
    session_type: string;
};

/** IDs aller Vorlagen derselben Einheit; die eigene ID ist immer dabei. */
export function sameUnitIds(planSessionId: string, templates: UnitTemplate[]): string[] {
    const own = templates.find((t) => t.id === planSessionId);
    if (!own?.plan_id) return [planSessionId];
    const ids = templates
        .filter((t) => t.plan_id === own.plan_id && t.day_of_week === own.day_of_week && t.session_type === own.session_type)
        .map((t) => t.id);
    return ids.includes(planSessionId) ? ids : [planSessionId, ...ids];
}
