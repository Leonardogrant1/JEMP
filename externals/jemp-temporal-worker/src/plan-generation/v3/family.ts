// Familie einer Übung für „höchstens eine je Tag“ (18.12., Prüfpunkt 4). Pure.
// exercises.family (Hauptübung und ihre Varianten, z. B. deadlift), sonst die
// Bewegung aus dem Slug (movementFamily: ohne Equipment, Griff, Haltung).
// Einseitig (einbeinig/einarmig, auch abwechselnd) ist eine eigene Familie:
// Dumbbell RDL und Single-Leg RDL dürfen an einem Tag stehen.
import { movementFamily } from '../v2/week-variation'

/** Rahmen-Übungen, die die Familienregel nicht betreffen: Einlaufen und
 *  Auslaufen der Sprint-Einheit sind Rahmen, keine Übung. */
export const FAMILY_EXEMPT_SLUGS = new Set(['easy_jog'])

export function dayFamily(ex: { slug: string; family?: string | null; laterality?: string | null }): string {
  const base = ex.family ?? movementFamily(ex.slug)
  return ex.laterality === 'unilateral' || ex.laterality === 'alternating' ? `${base}:einseitig` : base
}
