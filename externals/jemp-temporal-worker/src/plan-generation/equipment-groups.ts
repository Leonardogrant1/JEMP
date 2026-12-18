// Geräte je Übung (18.12.): exercise_equipments.requirement_group — gleiche Gruppe
// = Alternativen (eins davon reicht, z. B. Kurzhantel oder Kettlebell, Bank oder
// Box), verschiedene Gruppen = alle nötig (z. B. Langhantel UND Rack). Pure — auch
// von jemp-api gebundelt.

export type ExerciseEquipmentRow = {
  exercise_id: string | null
  equipment_id: string | null
  requirement_group?: number | null
}

/** Übung → Gerätegruppen (je Gruppe die Alternativen), Gruppen aufsteigend. */
export function equipmentGroupsByExercise(rows: ExerciseEquipmentRow[]): Map<string, Set<string>[]> {
  const byGroup = new Map<string, Map<number, Set<string>>>()
  for (const r of rows) {
    if (!r.exercise_id || !r.equipment_id) continue
    const groups = byGroup.get(r.exercise_id) ?? new Map<number, Set<string>>()
    const g = r.requirement_group ?? 1
    groups.set(g, (groups.get(g) ?? new Set()).add(r.equipment_id))
    byGroup.set(r.exercise_id, groups)
  }
  return new Map([...byGroup].map(([id, groups]) => [id, [...groups].sort(([a], [b]) => a - b).map(([, s]) => s)]))
}

/** Alle Gruppen bedient (je Gruppe mind. ein nutzbares Gerät)? Ohne Geräte immer. */
export function equipmentSatisfied(groups: Set<string>[] | undefined, usable: (equipmentId: string) => boolean): boolean {
  return (groups ?? []).every((g) => [...g].some(usable))
}
