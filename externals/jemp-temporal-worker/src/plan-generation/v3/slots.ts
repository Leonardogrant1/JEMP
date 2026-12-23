// Generator v3: Übungs-Slots aus dem v2-Wochenaufbau (Spec §3, §5). Pure, kein IO.
// Warm-up/Cool-down und Frame-Blöcke (Conditioning, Mobility, CoD) erzeugen hier
// keine Slots — die kommen über Prebuilt/Frame.
import { MD2_LOWER_MAX } from '../v2/match-day'
import type { WeekLayout } from '../week-layout'
import { ROLE_BLOCK } from './types'
import type { Slot, SlotSpec, WeekBlock } from './types'

/** Startwerte (Brief Task 9), werden auf der Vergleichsseite justiert. */
export const BLOCK_SLOTS = { plyo: 2, core: 1, accessory: 1, optional: 1 }

/** Höchstzahl Plyo-Übungen je Einheit nach Level (18.12.): Einsteiger 2, Mittel 3, Fortgeschritten 4. */
export function plyoCapForLevel(level: number | null): number {
  if (level === null) return 3
  return level < 30 ? 2 : level < 60 ? 3 : 4
}

/** Zusätzliche Plätze über die Basis hinaus vergibt das Auffüllen (fill.ts) nach
 *  Prioritäten und Zielzeit — hier nur die Basis je Block. */
function specsForDay(
  blocks: NonNullable<WeekLayout['workouts'][number]>['blocks'],
  carriesSprint: boolean,
  plyoCap: (variant: 'lower' | 'upper' | null) => number,
): Array<SlotSpec & { blockType: string }> {
  const out: Array<SlotSpec & { blockType: string }> = []
  const many = (n: number, blockType: string, spec: SlotSpec) => {
    for (let i = 0; i < n; i++) out.push({ ...spec, blockType })
  }
  for (const b of blocks) {
    const bt = b.block_type
    if (bt === 'lower_strength' || bt === 'upper_strength') {
      const patterns = b.patterns ?? []
      for (const p of patterns) {
        out.push({
          role: ROLE_BLOCK[bt], blockType: bt, pattern: p.pattern, emphasis: p.emphasis,
          // Nur normale Slots tragen das Ebenen-Kontingent (v2: schwere nie im Ebenen-Zyklus).
          ...(p.emphasis === 'normal' ? { dimension: 'strength_plane' as const } : {}),
        })
      }
    } else if (bt === 'plyo') {
      const variant = b.variant === 'lower' || b.variant === 'upper' ? b.variant : null
      // Power-Typ fest (filtert), Richtung weich (nur Bonus) — Spec 5.6.
      many(Math.min(BLOCK_SLOTS.plyo + (b.emphasis === 'heavy' ? 1 : 0), plyoCap(variant)), bt, {
        role: 'plyo', dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: variant,
        ...(b.exclude_power_kinds ? { excludePowerKinds: b.exclude_power_kinds } : {}),
      })
    } else if (bt === 'core') {
      many(BLOCK_SLOTS.core, bt, { role: 'core', dimension: 'core_plane' })
    } else if (bt === 'accessory') {
      many(BLOCK_SLOTS.accessory, bt, { role: 'accessory', dimension: 'accessory_focus' })
    } else if (bt === 'optional') {
      many(BLOCK_SLOTS.optional, bt, { role: ROLE_BLOCK.optional })
    }
  }
  if (carriesSprint) out.push({ role: 'sprint', blockType: 'sprint', dimension: 'sprint_type' })
  return out
}

type LayoutBlock = NonNullable<WeekLayout['workouts'][number]>['blocks'][number]

const LOWER_MIRROR: Record<string, string> = { hinge: 'knee_dominant', knee_dominant: 'hinge' }

/**
 * Blöcke eines Tages im Wochen-Block (Task 28, Leonardo 16.12.: Hinge und Knie
 * gehören in jeden Plan). Die v2-Abwechslung ergibt pro Woche oft 2:3, und mit
 * nur einem Unterkörper-Muster fehlt das andere ganz. B tauscht darum so viele
 * Unterkörper-Blöcke mit genau einem Muster vom häufigeren zum selteneren Muster,
 * dass A+B ausgeglichen ist (ceil(Differenz/2), Tage aufsteigend):
 * - normale zuerst,
 * - schwere nur, wenn A ein Muster ganz fehlt — der schwere Slot bleibt sonst
 *   über alle Wochen dieselbe Hauptübung.
 * Blöcke mit zwei Mustern bleiben, sie tragen schon beide.
 */
export function blocksForWeekBlock(layout: WeekLayout, dayOfWeek: number, weekBlock: WeekBlock): LayoutBlock[] {
  const blocks = layout.workouts.find((w) => w.day_of_week === dayOfWeek)?.blocks ?? []
  if (weekBlock === 'A') return blocks
  const mirrored = mirroredLowerBlocks(layout)
  return blocks.map((b) => {
    if (!mirrored.has(b)) return b
    const only = b.patterns![0]
    return { ...b, patterns: [{ ...only, pattern: LOWER_MIRROR[only.pattern] }] }
  })
}

/** Die Ein-Muster-Unterkörper-Blöcke, die B tauscht (s. blocksForWeekBlock). */
function mirroredLowerBlocks(layout: WeekLayout): Set<LayoutBlock> {
  const lower = [...layout.workouts].sort((a, b) => a.day_of_week - b.day_of_week)
    .flatMap((w) => w.blocks.filter((b) => b.block_type === 'lower_strength'))
  const count = (p: string) => lower.flatMap((b) => b.patterns ?? []).filter((x) => x.pattern === p).length
  const hinge = count('hinge')
  const knee = count('knee_dominant')
  if (hinge === knee) return new Set()
  const surplus = hinge > knee ? 'hinge' : 'knee_dominant'
  const singles = lower.filter((b) => b.patterns?.length === 1 && b.patterns[0].pattern === surplus)
  // Das häufigere Muster behält einen normalen Platz (einbeinig ab 60 min, v3/balance.ts).
  const normalSurplus = lower.flatMap((b) => b.patterns ?? []).filter((x) => x.pattern === surplus && x.emphasis !== 'heavy').length
  // Der schwere Slot tauscht nie (23.12.): dieselbe schwere Übung über alle 4 Wochen,
  // damit das Gewicht steigen kann — auch wenn dem Plan ein Muster ganz fehlt.
  const candidates = singles.filter((b) => b.patterns![0].emphasis !== 'heavy').slice(0, Math.max(0, normalSurplus - 1))
  return new Set(candidates.slice(0, Math.ceil(Math.abs(hinge - knee) / 2)))
}

/** Slots für Wochen-Block A und B (gleiche Struktur, B mit getauschtem Unterkörper-Muster, s. blocksForWeekBlock). */
export function buildSlots(
  layout: WeekLayout,
  plyoCap: (variant: 'lower' | 'upper' | null) => number = () => Infinity,
): Slot[] {
  // Nur Trainingstage (wie v2: carries_sprint_block zählt nur in der Trainings-Session).
  const days = layout.placement.days.filter((d) => d.session_type === 'training').sort((a, b) => a.day_of_week - b.day_of_week)
  const slots: Slot[] = []
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    for (const day of days) {
      const blocks = blocksForWeekBlock(layout, day.day_of_week, weekBlock)
      const counters = new Map<string, number>()
      const daySlots: Slot[] = []
      // MD-2 (18.12.): höchstens MD2_LOWER_MAX Unterkörper-Übungen — Unterkörper-Kraft
      // zuerst, danach Accessory/Kür ohne Unterkörper.
      const specs = specsForDay(blocks, day.carries_sprint_block, plyoCap)
      let lowerLeft = MD2_LOWER_MAX - specs.filter((s) => s.blockType === 'lower_strength').length
      for (const spec of specs) {
        const index = counters.get(spec.blockType) ?? 0
        counters.set(spec.blockType, index + 1)
        let notLowerBody = false
        if (day.days_to_game === 2 && (spec.blockType === 'accessory' || spec.blockType === 'optional')) {
          if (lowerLeft > 0) lowerLeft -= 1
          else notLowerBody = true
        }
        daySlots.push({
          ...spec,
          ...(notLowerBody ? { notLowerBody } : {}),
          key: `${weekBlock}:${day.day_of_week}:${spec.blockType}:${index}`,
          weekBlock,
          dayOfWeek: day.day_of_week,
          index,
        })
      }
      slots.push(...daySlots)
    }
  }
  return slots
}
