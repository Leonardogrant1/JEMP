// Generator v3: Übungs-Slots aus dem v2-Wochenaufbau (Spec §3, §5). Pure, kein IO.
// Warm-up/Cool-down und Frame-Blöcke (Conditioning, Mobility, CoD) erzeugen hier
// keine Slots — die kommen über Prebuilt/Frame.
import type { WeekLayout } from '../week-layout'
import { LIGHT_ADDITION_MIN_MINUTES } from '../week-layout-constants'
import { ROLE_BLOCK } from './types'
import type { Slot, SlotSpec, WeekBlock } from './types'

/** Startwerte (Brief Task 9), werden auf der Vergleichsseite justiert. */
export const BLOCK_SLOTS = { plyo: 2, core: 1, accessory: 1, optional: 1 }

/** Ab diesen Minuten bekommen Core und Accessory einen Slot mehr. */
export const EXTRA_SLOT_MIN_MINUTES = 75

function specsForDay(
  blocks: NonNullable<WeekLayout['workouts'][number]>['blocks'],
  minutes: number,
  carriesSprint: boolean,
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
      const heavy = patterns.find((p) => p.emphasis === 'heavy')
      if (heavy && minutes >= LIGHT_ADDITION_MIN_MINUTES) {
        out.push({ role: ROLE_BLOCK[bt], blockType: bt, pattern: heavy.pattern, emphasis: 'light' })
      }
    } else if (bt === 'plyo') {
      const variant = b.variant === 'lower' || b.variant === 'upper' ? b.variant : null
      // Power-Typ fest (filtert), Richtung weich (nur Bonus) — Spec 5.6.
      many(BLOCK_SLOTS.plyo + (b.emphasis === 'heavy' ? 1 : 0), bt, {
        role: 'plyo', dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: variant,
      })
    } else if (bt === 'core') {
      many(BLOCK_SLOTS.core + (minutes >= EXTRA_SLOT_MIN_MINUTES ? 1 : 0), bt, { role: 'core', dimension: 'core_plane' })
    } else if (bt === 'accessory') {
      many(BLOCK_SLOTS.accessory + (minutes >= EXTRA_SLOT_MIN_MINUTES ? 1 : 0), bt, { role: 'accessory', dimension: 'accessory_focus' })
    } else if (bt === 'optional') {
      many(BLOCK_SLOTS.optional, bt, { role: ROLE_BLOCK.optional })
    }
  }
  if (carriesSprint) out.push({ role: 'sprint', blockType: 'sprint', dimension: 'sprint_type' })
  return out
}

/** Slots für Wochen-Block A und B (gleiche Struktur, `weekBlock` unterschiedlich). */
export function buildSlots(layout: WeekLayout): Slot[] {
  // Nur Trainingstage (wie v2: carries_sprint_block zählt nur in der Trainings-Session).
  const days = layout.placement.days.filter((d) => d.session_type === 'training').sort((a, b) => a.day_of_week - b.day_of_week)
  const slots: Slot[] = []
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    for (const day of days) {
      const blocks = layout.workouts.find((w) => w.day_of_week === day.day_of_week)?.blocks ?? []
      const counters = new Map<string, number>()
      for (const spec of specsForDay(blocks, day.minutes, day.carries_sprint_block)) {
        const index = counters.get(spec.blockType) ?? 0
        counters.set(spec.blockType, index + 1)
        slots.push({
          ...spec,
          key: `${weekBlock}:${day.day_of_week}:${spec.blockType}:${index}`,
          weekBlock,
          dayOfWeek: day.day_of_week,
          index,
        })
      }
    }
  }
  return slots
}
