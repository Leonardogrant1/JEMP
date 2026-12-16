// Generator v3: gemeinsame Typen. Laufzeit-frei (wird von jemp-api gebündelt).
import type { V2Exercise } from '../v2/pool'

export type ExerciseRole =
  | 'kraft'
  | 'accessory'
  | 'kuer'
  | 'aktivierung'
  | 'warmup_mobility'
  | 'mini_dosis'
  | 'cooldown'
  | 'plyo'
  | 'core'
  | 'sprint'
  | 'cod'
  | 'kondition'
  | 'mobility_main'

export type AccessoryFocus =
  | 'hamstring'
  | 'leiste'
  | 'huefte'
  | 'knie'
  | 'wade'
  | 'fuss'
  | 'nacken'
  | 'griff'
  | 'schulter'

export type PriorityDimension =
  | 'plyo_direction'
  | 'accessory_focus'
  | 'strength_plane'
  | 'core_plane'
  | 'conditioning_format'
  | 'sprint_type'
  | 'power_type'

/** Qualität im Block plyo (Spec 5.6): reaktiver Bodenkontakt vs. Projektion einer Last/des Körpers. */
export type PowerType = 'plyometric' | 'ballistic'

export type WeekBlock = 'A' | 'B'

export type V3Exercise = V2Exercise & {
  roles: ExerciseRole[]
  heavy_ok: boolean
  focus: AccessoryFocus | null
  role_max_level: Partial<Record<ExerciseRole, number>> | null
  load_class: 1 | 2 | 3
  user_level: number | null
  power_type: PowerType | null
}

/** Blocktyp des Tages → Rolle der Übungen in diesem Block. */
export const ROLE_BLOCK: Record<string, ExerciseRole> = {
  lower_strength: 'kraft',
  upper_strength: 'kraft',
  accessory: 'accessory',
  optional: 'kuer',
  core: 'core',
  plyo: 'plyo',
  sprint: 'sprint',
  cod: 'cod',
  conditioning: 'kondition',
}

export type SlotSpec = {
  role: ExerciseRole
  pattern?: string
  emphasis?: 'heavy' | 'normal' | 'light'
  /** Festes Kontingent: filtert die Kandidaten (mit Rückfall auf andere Schlüssel). */
  dimension?: PriorityDimension
  quotaKey?: string
  /** Weiches Ziel: nur Bonus im Punktwert, kein Filter (Plyo: plyo_direction). */
  softDimension?: PriorityDimension
  softKey?: string
  plyoVariant?: 'lower' | 'upper' | null
}

export type Slot = SlotSpec & {
  /** `${weekBlock}:${dayOfWeek}:${blockType}:${index}` */
  key: string
  weekBlock: WeekBlock
  dayOfWeek: number
  blockType: string
  index: number
}

export type Selection = {
  slot: Slot
  exercise: V3Exercise | null
  reason: string
  candidateCount: number
}

export type PriorityRow = {
  athletic_group: string | null
  sport_id: string | null
  dimension: PriorityDimension
  key: string
  weight: number
}
