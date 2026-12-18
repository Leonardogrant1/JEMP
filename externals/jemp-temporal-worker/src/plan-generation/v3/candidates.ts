// Generator v3: Kandidaten je Slot (Spec 5.2, Schritt 1). Pure.
// Wird von jemp-api (Swap) gebündelt: hier NIE openai/zod/temporal importieren,
// auch nicht transitiv. v2/pool.ts zieht zur Laufzeit nur ../taxonomy (pure).
import { LOWER_BODY_REGIONS } from '../v2/match-day'
import { isOvercomingIsometric, PLYO_CATEGORIES } from '../v2/pool'
import { ROLE_BLOCK, type ExerciseRole, type MiniPlyo, type PowerKind, type SlotSpec, type V3Exercise } from './types'

/** Power-Art einer Plyo-Übung (Kontingent power_type, 18.12.): ballistic = Schwung,
 *  plyometric submaximal = schnelle Füße, sonst (maximal, Landung) = Max-Sprung. */
export function powerKind(ex: Pick<V3Exercise, 'power_type' | 'plyo_type'>): PowerKind | null {
  if (ex.power_type === 'ballistic') return 'swing'
  if (ex.power_type === 'plyometric') return ex.plyo_type === 'submaximal' ? 'quick_feet' : 'max_jump'
  return null
}

/** Level-Grenzen je Rolle: min_level gilt immer. Ist role_max_level gesetzt,
 *  gilt dessen Wert für die Rolle (fehlt die Rolle dort: 100), sonst max_level.
 *  Level null (unbekannt) → keine Grenze. */
export function withinRoleLevel(ex: V3Exercise, role: ExerciseRole, level: number | null): boolean {
  if (level === null) return true
  if (level < ex.min_level) return false
  const max = ex.role_max_level ? (ex.role_max_level[role] ?? 100) : ex.max_level
  return level <= max
}

/** Fußarbeit (Leiter-Muster, 18.12.): eigene Unterart der schnellen Füße. */
export const isFootwork = (ex: Pick<V3Exercise, 'plyo_slot'>): boolean => ex.plyo_slot === 'footwork'

/** Leiter-Drill fürs Warm-up: Fußarbeit mit Rolle mini_dosis, bis Intensität 6. */
export const isWarmupLadder = (ex: Pick<V3Exercise, 'plyo_slot' | 'roles' | 'intensity_score'>): boolean =>
  isFootwork(ex) && ex.roles.includes('mini_dosis') && (ex.intensity_score ?? 10) <= 6

/** Leiter am Ende des Warm-ups (18.12.): je Drill 2 Leiterlängen. */
export const WARMUP_LADDER_DOSE = { sets: 1, lengths: 2 }
const WARMUP_LADDER_MAX = 3
const ICKEY_SHUFFLE = 'agility_ladder_ickey_shuffle'

/** 2–3 verschiedene Leiter-Drills, gemischt: einer vorwärts, einer seitlich,
 *  optional Ickey Shuffle — sonst, was da ist (auch nur einer). `ordered` ist
 *  schon nach Punktwert sortiert. */
export function pickLadderDrills<T extends { slug: string; plyo_direction?: string | null }>(ordered: T[]): T[] {
  const out: T[] = []
  const add = (ex: T | undefined) => { if (ex && !out.includes(ex) && out.length < WARMUP_LADDER_MAX) out.push(ex) }
  add(ordered.find((e) => e.plyo_direction !== 'lateral'))
  // Seitlich: lieber ein anderer Drill als Ickey, der kommt ohnehin optional dazu.
  add(ordered.find((e) => e.plyo_direction === 'lateral' && e.slug !== ICKEY_SHUFFLE)
    ?? ordered.find((e) => e.plyo_direction === 'lateral'))
  add(ordered.find((e) => e.slug === ICKEY_SHUFFLE))
  for (const e of ordered) if (out.length < 2) add(e)
  return out
}

/** Leiter-Drills nach Sportstil (18.12.): Überkreuzen/Hüftrotation nie für
 *  Kampfsport, Drills im Kampfstand nur für Kampfsport. */
export function sportStyleOk(
  ex: { crosses_feet?: boolean | null; fight_stance?: boolean | null },
  athleticGroup: string | null | undefined,
): boolean {
  const combat = !!athleticGroup && athleticGroup.startsWith('combat_')
  if (ex.crosses_feet && combat) return false
  if (ex.fight_stance && !combat) return false
  return true
}

/** Unterkörper-Säule: Plyo-Kategorien wie v2, dazu Kategorie strength — Cleans,
 *  Snatches, Jerks und Swings mit Rolle plyo zählen als Unterkörper-Power (Spec 5.6). */
const isLowerPlyo = (ex: V3Exercise) => PLYO_CATEGORIES.has(ex.category_slug) || ex.category_slug === 'strength'

/** Plyo-Kategorie passend zur Säule (wie exerciseMatchesBlock, Block plyo). */
function plyoCategoryFits(ex: V3Exercise, variant: SlotSpec['plyoVariant']): boolean {
  if (variant === 'upper') return ex.category_slug === 'upper_body_plyometrics'
  // Fußarbeit zählt unten, egal in welcher Kategorie (Ickey Shuffle liegt in cod).
  if (variant === 'lower') return isLowerPlyo(ex) || isFootwork(ex) || !!ex.rotation_lower_body_driven
  return isLowerPlyo(ex) || isFootwork(ex) || ex.category_slug === 'upper_body_plyometrics'
}

/** Höchste Intensität der ruhigen schnellen Füße (Pogos, Side-to-Side, Plate Taps). */
export const LOW_QUICK_FEET_MAX_INTENSITY = 5

/** Mini-Plyo am Oberkörper-Tag (18.12.): Rotationswürfe, Oberkörper-Plyo oder
 *  ruhige schnelle Füße (submaximal, Intensität ≤ 5, keine Leiter). */
function fitsMiniPlyo(ex: V3Exercise, mini: MiniPlyo): boolean {
  if (mini === 'rotation') return ex.category_slug === 'upper_body_plyometrics' && ex.plyo_direction === 'rotational'
  if (mini === 'upper') return ex.category_slug === 'upper_body_plyometrics'
  return isLowerPlyo(ex) && !isFootwork(ex) && ex.plyo_type === 'submaximal'
    && (ex.intensity_score ?? 10) <= LOW_QUICK_FEET_MAX_INTENSITY
}

/** Echtes Überkopf-Drücken: vertikales Drücken ohne Landmine und Dips (18.12.). */
export const isOverheadPress = (ex: V3Exercise): boolean =>
  ex.strength_pattern === 'push_vertical' && !/landmine|dip/.test(ex.slug)

/** Swings zählen für die Einbein/Beidbein-Regel nicht als Hinge-Kraftübung. */
const isSwing = (ex: V3Exercise): boolean => ex.power_type === 'ballistic'

/** Bevorzugte Kandidaten eines Kraft-Slots nach Seitigkeit (18.12.), ohne Swings.
 *  Schwerer Knie-Slot ohne beidbeinige Option mit Last (Zuhause ohne schwere
 *  Gewichte): einbeinig darf mit. Leere Liste = kein Vorzug (Aufrufer fällt zurück). */
export function lateralityPreferred(cands: V3Exercise[], spec: SlotSpec): V3Exercise[] {
  if (!spec.laterality) return cands
  const unilateral = (ex: V3Exercise) => ex.laterality === 'unilateral' || ex.laterality === 'alternating'
  const preferred = cands.filter((ex) => !isSwing(ex) && (spec.laterality === 'bilateral' ? ex.laterality === 'bilateral' : unilateral(ex)))
  if (spec.laterality === 'bilateral' && spec.emphasis === 'heavy' && spec.pattern === 'knee_dominant'
    && preferred.every((ex) => ex.load_class < 2)) {
    return cands.filter((ex) => !isSwing(ex))
  }
  return preferred
}

/** Übung füllt den Slot: Rolle und Muster/Richtung/Thema passen. Ort, Equipment,
 *  Level, Verletzung und Sport-Gate filtert der Aufrufer. */
export function fillsSlot(ex: V3Exercise, spec: SlotSpec): boolean {
  if (!ex.roles.includes(spec.role)) return false
  if (spec.notLowerBody && ex.body_region && LOWER_BODY_REGIONS.has(ex.body_region)) return false
  const key = spec.quotaKey
  switch (spec.role) {
    case 'kraft':
      // Kein quotaKey-Filter: die Ebene (strength_plane) ist nur ein Bonus im Punktwert.
      if (ex.strength_pattern !== spec.pattern) return false
      // Überwindende Isometrie und Kombi-Übungen (Step-Up to Press, Thruster, 18.12.) nur als leichte Ergänzung.
      if (isOvercomingIsometric(ex) || ex.is_combo) return spec.emphasis === 'light'
      if (spec.emphasis === 'heavy') return ex.heavy_ok && !ex.light_only
      return true
    case 'plyo':
      if (spec.mini) return fitsMiniPlyo(ex, spec.mini)
      // Fest: Power-Art. Die Richtung (softKey) wählt select.ts mit Rückfall vor.
      if (!plyoCategoryFits(ex, spec.plyoVariant)) return false
      const kind = powerKind(ex)
      if (kind && spec.excludePowerKinds?.includes(kind)) return false
      // Unterkörper-Block (18.12.): Rotations-Schwünge nur aus Beinen/Hüfte (Flag).
      if (spec.plyoVariant === 'lower' && ex.plyo_direction === 'rotational' && powerKind(ex) === 'swing' && !ex.rotation_lower_body_driven) return false
      return key === undefined || powerKind(ex) === key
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
 *  aktuellen Übung (Power-Typ/Fokus/Ebene/Sprint-Typ; Plyo-Richtung als weiches Ziel). Kraft nimmt das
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
      const emphasis = isOvercomingIsometric(current) || current.is_combo ? 'light' : (patternEmphasis ?? 'normal')
      return { role, pattern, emphasis }
    }
    case 'plyo': {
      const plyoVariant = current.category_slug === 'upper_body_plyometrics' ? 'upper' : 'lower'
      const kind = powerKind(current)
      return {
        role,
        ...(kind ? { dimension: 'power_type' as const, quotaKey: kind } : {}),
        ...(current.plyo_direction ? { softDimension: 'plyo_direction' as const, softKey: current.plyo_direction } : {}),
        plyoVariant,
      }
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
