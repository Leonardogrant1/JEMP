// Generator v3: gemeinsame Typen. Laufzeit-frei (wird von jemp-api gebündelt).
import type { V2Exercise } from '../v2/pool'

export type ExerciseRole =
  | 'kraft'
  | 'accessory'
  | 'kuer'
  | 'aktivierung'
  /** Warm-up Phase a (18.12.): Puls hoch, 2–3 min. */
  | 'puls'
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
  /** Leiter-Drills je Sport (Schlüssel ladder): 0 = keine Leiter (18.12.). */
  | 'footwork'
  /** Kraft-Balance der Woche (18.12.), Schlüssel pull: 1 = Ziehen ≥ Drücken, 2 = 1,5–2×;
   *  overhead > 0: ein vertikaler Drück-Platz je Woche echt überkopf. Kein Kontingent. */
  | 'strength_balance'
  /** Mini-Plyo am Oberkörper-Tag (18.12.): Gewicht > 0 = diese Art, höheres zuerst. Kein Kontingent. */
  | 'mini_plyo'

/** Qualität im Block plyo (Spec 5.6): reaktiver Bodenkontakt vs. Projektion einer Last/des Körpers. */
export type PowerType = 'plyometric' | 'ballistic'

/** Kontingent-Schlüssel im Block plyo (18.12.): Schwung (ballistic), Max-Sprung
 *  (plyometric, maximal oder Landung) und schnelle Füße (plyometric, submaximal). */
export type PowerKind = 'swing' | 'max_jump' | 'quick_feet'

export type WeekBlock = 'A' | 'B'

export type V3Exercise = V2Exercise & {
  roles: ExerciseRole[]
  heavy_ok: boolean
  focus: AccessoryFocus | null
  role_max_level: Partial<Record<ExerciseRole, number>> | null
  load_class: 1 | 2 | 3
  user_level: number | null
  power_type: PowerType | null
  /** Braucht einen Medizinball (Mini-Plyo: Medizinball vor Kabel/Landmine). */
  medicine_ball?: boolean
  /** Am Boden (Vierfüßler, Bauchlage, Stütz): im Warm-up höchstens eine (18.12.). */
  is_floor?: boolean
  /** Kombi-Übung (Step-Up to Press, Thruster): im Kraftblock nur als leichte Ergänzung (18.12.). */
  is_combo?: boolean
  /** Rotations-Plyo aus Beinen/Hüfte im Stand: darf den Schwung-Platz im Unterkörper-Plyo-Block nehmen (18.12.). */
  rotation_lower_body_driven?: boolean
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
  /** Zweites Ziel neben dem Kontingent. Plyo-Richtung (18.12.): Vorzug mit Rückfall
   *  auf alle der Power-Art, dazu Bonus im Punktwert. */
  softDimension?: PriorityDimension
  softKey?: string
  plyoVariant?: 'lower' | 'upper' | null
  /** Mini-Plyo am Oberkörper-Tag (18.12.): Rotationswurf, Oberkörper-Plyo oder
   *  ruhige schnelle Füße — nie intensiver Unterkörper-Plyo. */
  mini?: MiniPlyo
  /** Unterkörper-Kraft (18.12.): bevorzugt beidbeinig bzw. einbeinig — mit Rückfall auf alle. */
  laterality?: 'bilateral' | 'unilateral'
  /** Echte Überkopf-Übung bevorzugt (strength_balance/overhead) — mit Rückfall auf alle. */
  overhead?: boolean
  /** Plyo: diese Power-Arten nie (MD-2 ohne Max-Sprünge, 18.12.) — ohne Rückfall. */
  excludePowerKinds?: string[]
  /** Keine Unterkörper-Übung (MD-2: höchstens 2 Unterkörper-Übungen, 18.12.) — ohne Rückfall. */
  notLowerBody?: boolean
}

export const MINI_PLYO_KINDS = ['rotation', 'upper', 'quick_feet_low'] as const
export type MiniPlyo = typeof MINI_PLYO_KINDS[number]

export type Slot = SlotSpec & {
  /** `${weekBlock}:${dayOfWeek}:${blockType}:${index}` */
  key: string
  weekBlock: WeekBlock
  dayOfWeek: number
  blockType: string
  index: number
  /** Beim Auffüllen ergänzt (18.12.): steht nur in den Wochen, deren Auffüllen ihn nennt. */
  extra?: boolean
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
