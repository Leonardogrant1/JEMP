// Ort je Trainingstag vorausgewählt (18.12.): Bei mehreren Orten hat jeder
// Trainingstag genau einen Ort — der Generator holt die Übungen erst, wenn der
// Ort feststeht. Ohne Wahl des Nutzers gilt der am besten ausgestattete Ort.
// Bei einem Ort gibt es keine Tages-Zuordnung (wie bisher).

export type EnvRef = { id: string; slug: string };

/** Reihenfolge der Vorauswahl: am besten ausgestattet zuerst. */
const ENV_PREFERENCE = ['gym', 'home', 'outdoor'];

/** Vorausgewählter Ort unter den Orten des Nutzers; ohne Ort null. */
export function preferredEnvironmentId(envs: EnvRef[]): string | null {
    for (const slug of ENV_PREFERENCE) {
        const hit = envs.find((e) => e.slug === slug);
        if (hit) return hit.id;
    }
    return envs[0]?.id ?? null;
}

/** Orte aus den parallelen ID-/Slug-Listen des Onboarding-Stores. */
export function envRefs(ids: string[], slugs: string[]): EnvRef[] {
    return ids.map((id, i) => ({ id, slug: slugs[i] ?? id }));
}

/**
 * Ort je Trainingstag: gültige Wahl bleibt, jeder andere Tag bekommt den
 * vorausgewählten Ort. Bei höchstens einem Ort leer.
 */
export function fillDayEnvironments(
    days: number[],
    current: Record<number, string>,
    envs: EnvRef[],
): Record<number, string> {
    if (envs.length <= 1) return {};
    const valid = new Set(envs.map((e) => e.id));
    const fallback = preferredEnvironmentId(envs)!;
    return Object.fromEntries(days.map((day) => [day, valid.has(current[day]) ? current[day] : fallback]));
}

type DayEnvironment = { day_of_week: number; environment_id: string };

/** fillDayEnvironments im Listenformat von user_profiles.day_environments. */
export function fillDayEnvironmentList(days: number[], current: DayEnvironment[], envs: EnvRef[]): DayEnvironment[] {
    const map = fillDayEnvironments(days, Object.fromEntries(current.map((d) => [d.day_of_week, d.environment_id])), envs);
    return Object.entries(map)
        .map(([day, environment_id]) => ({ day_of_week: Number(day), environment_id }))
        .sort((a, b) => a.day_of_week - b.day_of_week);
}

/** Wert für user_profiles.day_environments: jeder Trainingstag mit Ort, ohne Zuordnung null. */
export function dayEnvironmentsForProfile(days: number[], current: DayEnvironment[], envs: EnvRef[]): DayEnvironment[] | null {
    const list = fillDayEnvironmentList(days, current, envs);
    return list.length > 0 ? list : null;
}
