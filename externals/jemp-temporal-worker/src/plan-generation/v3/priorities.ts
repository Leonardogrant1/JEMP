// Generator v3: Prioritäten-Auflösung (Spec 4.3): Sport > Gruppe > general > 1.
import { MINI_PLYO_KINDS, type PriorityDimension, type PriorityRow } from './types'

const PATTERNS = ['knee_dominant', 'hinge', 'push', 'pull']
const PLANES = ['sagittal', 'frontal', 'transverse']

export const DIMENSION_KEYS: Record<PriorityDimension, string[]> = {
  plyo_direction: ['vertical', 'horizontal', 'lateral', 'rotational'],
  accessory_focus: ['hamstring', 'leiste', 'huefte', 'knie', 'wade', 'fuss', 'nacken', 'griff', 'schulter'],
  strength_plane: PATTERNS.flatMap((p) => PLANES.map((pl) => `${p}:${pl}`)),
  core_plane: ['sagittal', 'frontal', 'transverse'],
  conditioning_format: ['extensive', 'intensive', 'rounds'],
  sprint_type: ['acceleration', 'max_velocity', 'resisted'],
  // Dimension heißt weiter power_type, die Schlüssel sind die Power-Arten (powerKind).
  power_type: ['swing', 'max_jump', 'quick_feet'],
  // Kein Kontingent: nur das Gewicht zählt (Leiter im Warm-up/Plyo-Block ja/nein).
  footwork: ['ladder'],
  // Kein Kontingent: Gewicht der Ziehen-Seite (v2/strength-balance pullRatioForWeight),
  // overhead > 0 = Überkopfdrücken Pflicht (balance.ts).
  strength_balance: ['pull', 'overhead'],
  // Kein Kontingent: Mini-Plyo-Arten am Oberkörper-Tag (fill.ts miniPlyoKinds).
  mini_plyo: [...MINI_PLYO_KINDS],
}

const DEFAULT_WEIGHT = 1
type Weight = 0 | 1 | 2 | 3

export function resolvePriorities(
  rows: PriorityRow[],
  athleticGroup: string | null,
  sportId: string | null,
): (dimension: PriorityDimension, key: string) => Weight {
  const sport = new Map<string, number>()
  const group = new Map<string, number>()
  const general = new Map<string, number>()
  for (const r of rows) {
    const k = `${r.dimension}|${r.key}`
    if (r.sport_id) {
      if (r.sport_id === sportId) sport.set(k, r.weight)
    } else if (r.athletic_group === 'general') general.set(k, r.weight)
    else if (r.athletic_group && r.athletic_group === athleticGroup) group.set(k, r.weight)
  }
  return (dimension, key) => {
    const k = `${dimension}|${key}`
    // has() statt ||: Gewicht 0 ist ein gültiger Wert und fällt nicht durch.
    const w = sport.has(k) ? sport.get(k)! : group.has(k) ? group.get(k)! : general.has(k) ? general.get(k)! : DEFAULT_WEIGHT
    return w as Weight
  }
}

export function weightsFor(
  lookup: (dimension: PriorityDimension, key: string) => number,
  dimension: PriorityDimension,
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const key of DIMENSION_KEYS[dimension]) out[key] = lookup(dimension, key)
  return out
}
