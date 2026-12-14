export type PlanEntry = 'start' | 'returning' | 'incomplete';

/** Unvollständiges Profil schlägt alles; sonst Rückkehrer mit Plan, sonst Start. */
export function decidePlanEntry(a: { complete: boolean; hasPlan: boolean }): PlanEntry {
    if (!a.complete) return 'incomplete';
    return a.hasPlan ? 'returning' : 'start';
}

/** Route in den Plan-Chat; 'start' hat keine Route (Generierung startet direkt). */
export function planChatRoute(entry: Exclude<PlanEntry, 'start'>): { pathname: '/plan-chat'; params: { mode: string } } {
    return { pathname: '/plan-chat', params: { mode: entry } };
}
