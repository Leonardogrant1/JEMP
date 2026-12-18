// Spieltags-Regeln im Wochenaufbau (18.12., nur v3 über match_day_rules):
// - MD-1 (Tag vor dem Spiel): kein Unterkörper, kein Plyo, keine Ergänzungen —
//   nur Warm-up (leichte Aktivierung), Oberkörper ohne schweren Slot, Core, Cool-down.
// - MD-2: Unterkörper höchstens moderat (kein schwerer Slot), Plyo ohne Max-Sprünge.
// Schwerer Unterkörper so früh wie möglich regelt die Lead-Zuweisung (composition.ts).
import type { PlannedWorkoutBlock } from '../week-layout'

const MD1_BLOCKS = new Set(['warmup', 'upper_strength', 'core', 'cooldown'])

/** MD-2: höchstens so viele Unterkörper-Übungen, Accessory und Kür eingerechnet (18.12.). */
export const MD2_LOWER_MAX = 2
/** Unterkörper-Regionen (wie BLOCK_PREP_REGIONS.lower_strength in pool.ts). */
export const LOWER_BODY_REGIONS = new Set(['hip', 'glute', 'hamstring', 'quad', 'groin', 'ankle', 'calf'])

type CountedSlot = { blockType: string; notLowerBody?: boolean }
/** Plätze eines MD-2-Tages, die Unterkörper tragen können: Unterkörper-Kraft und Accessory/Kür ohne Sperre. */
export const md2LowerCount = (slots: CountedSlot[]): number => slots.filter((s) =>
  s.blockType === 'lower_strength' || ((s.blockType === 'accessory' || s.blockType === 'optional') && !s.notLowerBody)).length

/** Tage bis zum nächsten Spiel/Turnier (vorwärts, über das Wochenende); ohne Spiel Infinity. */
export function daysUntilGame(dow: number, gameDays: number[]): number {
  if (gameDays.length === 0) return Infinity
  return Math.min(...gameDays.map((g) => (((g - dow) % 7) + 7) % 7 || 7))
}

const withoutHeavy = (b: PlannedWorkoutBlock): PlannedWorkoutBlock => ({
  ...b,
  emphasis: b.emphasis === 'heavy' ? 'normal' : b.emphasis,
  ...(b.patterns ? { patterns: b.patterns.map((p) => ({ ...p, emphasis: 'normal' as const })) } : {}),
})

export function applyMatchDayRules(
  plan: Map<number, PlannedWorkoutBlock[]>,
  gameDays: number[],
  notes: string[],
): Map<number, PlannedWorkoutBlock[]> {
  const out = new Map<number, PlannedWorkoutBlock[]>()
  for (const [dow, blocks] of plan) {
    const until = daysUntilGame(dow, gameDays)
    if (until === 1) {
      const removed = blocks.filter((b) => !MD1_BLOCKS.has(b.block_type)).map((b) => b.block_type)
      if (removed.length > 0) notes.push(`Tag ${dow} (MD-1): ohne ${removed.join(', ')}`)
      out.set(dow, blocks.filter((b) => MD1_BLOCKS.has(b.block_type))
        .map((b) => (b.block_type === 'upper_strength' ? withoutHeavy(b) : b)))
    } else if (until === 2) {
      out.set(dow, blocks.map((b) => {
        if (b.block_type === 'lower_strength') return withoutHeavy(b)
        if (b.block_type === 'plyo') return { ...b, emphasis: 'light' as const, exclude_power_kinds: ['max_jump'] }
        return b
      }))
    } else out.set(dow, blocks)
  }
  return out
}
