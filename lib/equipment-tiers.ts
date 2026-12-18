// Geräte-Stufen je Ort (18.12., environment_equipments.tier): standard =
// vorausgesetzt (vorausgewählt, abwählbar), ask = für Athletiktraining wichtig,
// aktiv abfragen (nicht vorausgewählt), optional = nur wenn angegeben.
export type EquipmentTier = 'standard' | 'ask' | 'optional';
export const EQUIPMENT_TIER_ORDER: EquipmentTier[] = ['standard', 'ask', 'optional'];

export type TieredEquipment = {
    id: string; slug: string; name_i18n: Record<string, string> | null; hint_i18n?: Record<string, string> | null; tier: EquipmentTier;
};

const rank = (t: EquipmentTier) => EQUIPMENT_TIER_ORDER.indexOf(t);

/** Zeilen aus environment_equipments → Geräte; an mehreren Orten zählt die beste Stufe. */
export function mergeTierRows(
    rows: { tier?: string | null; equipment: { id: string; slug: string; name_i18n: unknown; hint_i18n?: unknown } | null }[],
): TieredEquipment[] {
    const map = new Map<string, TieredEquipment>();
    for (const row of rows) {
        const eq = row.equipment;
        if (!eq) continue;
        const tier = (EQUIPMENT_TIER_ORDER as string[]).includes(row.tier ?? '') ? row.tier as EquipmentTier : 'standard';
        const prev = map.get(eq.id);
        if (!prev || rank(tier) < rank(prev.tier)) {
            map.set(eq.id, {
                id: eq.id, slug: eq.slug, name_i18n: eq.name_i18n as Record<string, string> | null,
                hint_i18n: (eq.hint_i18n ?? null) as Record<string, string> | null, tier,
            });
        }
    }
    return [...map.values()];
}

/** Gruppen in Stufen-Reihenfolge, leere fallen weg. */
export function groupByTier<T extends { tier?: EquipmentTier }>(items: T[]): { tier: EquipmentTier; items: T[] }[] {
    return EQUIPMENT_TIER_ORDER
        .map((tier) => ({ tier, items: items.filter((i) => (i.tier ?? 'standard') === tier) }))
        .filter((g) => g.items.length > 0);
}

/** Vorauswahl: Standard ohne Abwahl, Extras nur wenn ausdrücklich gewählt. */
export function isPreselected(item: { id: string; tier?: EquipmentTier }, deselected: Set<string>, chosen: Set<string>): boolean {
    if (deselected.has(item.id)) return false;
    return (item.tier ?? 'standard') === 'standard' || chosen.has(item.id);
}
