// Generator v3: Kandidaten je Slot (Spec 5.2, Schritt 1). Pure.
// Wird von jemp-api (Swap) gebündelt: hier NIE openai/zod/temporal importieren,
// auch nicht transitiv. v2/pool.ts zieht zur Laufzeit nur ../taxonomy (pure).
import { isOvercomingIsometric, PLYO_CATEGORIES } from '../v2/pool'
import { ROLE_BLOCK, type ExerciseRole, type SlotSpec, type V3Exercise } from './types'

/** Level-Grenzen je Rolle: min_level gilt immer. Ist role_max_level gesetzt,
 *  gilt dessen Wert für die Rolle (fehlt die Rolle dort: 100), sonst max_level.
 *  Level null (unbekannt) → keine Grenze. */
export function withinRoleLevel(ex: V3Exercise, role: ExerciseRole, level: number | null): boolean {
  if (level === null) return true
  if (level < ex.min_level) return false
  const max = ex.role_max_level ? (ex.role_max_level[role] ?? 100) : ex.max_level
  return level <= max
}

/** Plyo-Kategorie passend zur Säule (wie exerciseMatchesBlock, Block plyo). */
function plyoCategoryFits(ex: V3Exercise, variant: SlotSpec['plyoVariant']): boolean {
  if (variant === 'upper') return ex.category_slug === 'upper_body_plyometrics'
  if (variant === 'lower') return PLYO_CATEGORIES.has(ex.category_slug)
  return PLYO_CATEGORIES.has(ex.category_slug) || ex.category_slug === 'upper_body_plyometrics'
}

/** Übung füllt den Slot: Rolle und Muster/Richtung/Thema passen. Ort, Equipment,
 *  Level, Verletzung und Sport-Gate filtert der Aufrufer. */
export function fillsSlot(ex: V3Exercise, spec: SlotSpec): boolean {
  if (!ex.roles.includes(spec.role)) return false
  const key = spec.quotaKey
  switch (spec.role) {
    case 'kraft':
      // Kein quotaKey-Filter: die Ebene (strength_plane) ist nur ein Bonus im Punktwert.
      if (ex.strength_pattern !== spec.pattern) return false
      if (isOvercomingIsometric(ex)) return spec.emphasis === 'light'
      if (spec.emphasis === 'heavy') return ex.heavy_ok && !ex.light_only
      return true
    case 'plyo':
      if (!plyoCategoryFits(ex, spec.plyoVariant)) return false
      return key === undefined || ex.plyo_direction === key
    case 'accessory':
      return key === undefined || ex.focus === key
    case 'core':
      return key === undefined || ex.movement_type === key
    case 'sprint':
      return key === undefined || ex.sprint_type === key
    default:
      return true
  }
}

/** Slot für den Übungstausch: Rolle aus dem Blocktyp, Schlüssel aus der
 *  aktuellen Übung (Richtung/Fokus/Ebene/Sprint-Typ). Kraft nimmt das
 *  zugewiesene Muster (sonst das der Übung); eine überwindende Isometrie
 *  tauscht im leichten Slot, sonst gilt die Gewichtung des Musters.
 *  null: Blocktyp ohne v3-Rolle oder Kraft ohne Muster. */
export function swapSlotSpec(
  blockType: string,
  current: V3Exercise,
  assignedPattern: string | null,
  patternEmphasis: 'heavy' | 'normal' | null,
): SlotSpec | null {
  const role = ROLE_BLOCK[blockType]
  if (!role) return null
  switch (role) {
    case 'kraft': {
      const pattern = assignedPattern ?? current.strength_pattern
      if (!pattern) return null
      const emphasis = isOvercomingIsometric(current) ? 'light' : (patternEmphasis ?? 'normal')
      return { role, pattern, emphasis }
    }
    case 'plyo': {
      const plyoVariant = current.category_slug === 'upper_body_plyometrics' ? 'upper' : 'lower'
      return current.plyo_direction
        ? { role, dimension: 'plyo_direction', quotaKey: current.plyo_direction, plyoVariant }
        : { role, plyoVariant }
    }
    case 'accessory':
      return current.focus ? { role, dimension: 'accessory_focus', quotaKey: current.focus } : { role }
    case 'core':
      return current.movement_type ? { role, dimension: 'core_plane', quotaKey: current.movement_type } : { role }
    case 'sprint':
      return current.sprint_type ? { role, dimension: 'sprint_type', quotaKey: current.sprint_type } : { role }
    default:
      return { role }
  }
}
