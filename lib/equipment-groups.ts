// Geräte einer Übung nach exercise_equipments.requirement_group (18.12.):
// gleiche Gruppe = Alternativen („oder“), verschiedene Gruppen = alle nötig.
export type EquipmentItem = { slug: string; name_i18n: Record<string, string> | null };

export function groupEquipment(
    rows: { requirement_group?: number | null; equipment: EquipmentItem | null }[],
): EquipmentItem[][] {
    const byGroup = new Map<number, EquipmentItem[]>();
    for (const row of rows) {
        if (!row.equipment?.slug) continue;
        const g = row.requirement_group ?? 1;
        byGroup.set(g, [...(byGroup.get(g) ?? []), row.equipment]);
    }
    return [...byGroup].sort(([a], [b]) => a - b).map(([, items]) => items);
}
