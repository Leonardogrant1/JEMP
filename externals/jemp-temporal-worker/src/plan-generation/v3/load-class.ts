// Generator v3: Lastklasse (Spec 5.2). Laufzeit-frei (wird von jemp-api gebündelt):
// hier NIE openai/zod/temporal importieren.

/** Lastklasse je Equipment-Slug. Nicht gelistet (Band, Stange, Box …) = Klasse 1. */
export const LOAD_CLASS_BY_EQUIPMENT: Record<string, 2 | 3> = {
  barbell: 3,
  trap_bar: 3,
  machines: 3,
  cable_machine: 3,
  sled: 3,
  squat_rack: 3,
  dumbbell: 2,
  kettlebell: 2,
  landmine: 2,
  plate: 2,
  medicine_ball: 2,
  weight_belt: 2,
}

/** Höchste Lastklasse des nutzbaren Equipments; ohne Gerät 1. */
export function loadClassOf(usableEquipmentSlugs: string[]): 1 | 2 | 3 {
  let best: 1 | 2 | 3 = 1
  for (const slug of usableEquipmentSlugs) {
    const c = LOAD_CLASS_BY_EQUIPMENT[slug]
    if (c !== undefined && c > best) best = c
  }
  return best
}
