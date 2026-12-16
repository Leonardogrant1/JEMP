import { describe, it, expect } from 'vitest'
import { buildSlots, BLOCK_SLOTS } from '../slots'
import type { WeekLayout, PlannedWorkoutBlock } from '../../week-layout'

const mkLayout = (
  days: Array<{ dow: number; minutes: number; sprint?: boolean; blocks: PlannedWorkoutBlock[] }>,
): WeekLayout =>
  ({
    placement: {
      days: days.map((d) => ({
        day_of_week: d.dow, session_type: 'training', minutes: d.minutes, dose: 'normal',
        carries_sprint_block: d.sprint ?? false, carries_conditioning_finisher: false,
        heavy_lower: false, suppress_micro_dose: false,
      })),
      carrier: 'none', notes: [],
    },
    workouts: days.map((d) => ({ day_of_week: d.dow, blocks: d.blocks, dropped: [], estimated_minutes: d.minutes })),
    carrier: 'none', notes: [],
  }) as WeekLayout

const strength = (patterns: Array<[string, 'heavy' | 'normal']>): PlannedWorkoutBlock => ({
  block_type: 'lower_strength', variant: null, emphasis: patterns.some((p) => p[1] === 'heavy') ? 'heavy' : 'normal',
  patterns: patterns.map(([pattern, emphasis]) => ({ pattern, emphasis })),
})
const blk = (bt: any, variant: string | null = null, emphasis: any = 'normal'): PlannedWorkoutBlock =>
  ({ block_type: bt, variant, emphasis })

describe('buildSlots', () => {
  it('3-Tage-Woche: A und B haben identische Strukturen', () => {
    const layout = mkLayout([1, 3, 5].map((dow) => ({
      dow, minutes: 60, blocks: [strength([['knee_dominant', 'heavy'], ['pull_horizontal', 'normal']]), blk('plyo', 'lower'), blk('core'), blk('accessory'), blk('optional')],
    })))
    const slots = buildSlots(layout)
    const strip = (b: string) => slots.filter((s) => s.weekBlock === b).map(({ key, weekBlock, ...r }) => r)
    expect(strip('A').length).toBeGreaterThan(0)
    expect(strip('A')).toEqual(strip('B'))
  })

  it('60 Minuten ohne leichten Slot, 90 Minuten mit', () => {
    const b = () => [strength([['hinge', 'heavy'], ['push_vertical', 'normal']])]
    const a = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: b() }])).filter((s) => s.weekBlock === 'A')
    expect(a.map((s) => s.emphasis)).toEqual(['heavy', 'normal'])
    const c = buildSlots(mkLayout([{ dow: 1, minutes: 90, blocks: b() }])).filter((s) => s.weekBlock === 'A')
    expect(c.map((s) => s.emphasis)).toEqual(['heavy', 'normal', 'light'])
    expect(c[2]).toMatchObject({ role: 'kraft', pattern: 'hinge' })
    expect(c.map((x) => x.dimension)).toEqual([undefined, 'strength_plane', undefined])
  })

  it('kein leichter Slot ohne schweres Muster', () => {
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 90, blocks: [strength([['hinge', 'normal']])] }]))
    expect(s.filter((x) => x.emphasis === 'light')).toHaveLength(0)
  })

  it('Plyo: Variante, Dimension, +1 bei heavy', () => {
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: [blk('plyo', 'upper'), blk('plyo', 'lower', 'heavy'), blk('plyo', 'maximal')] }]))
      .filter((x) => x.weekBlock === 'A')
    expect(s.map((x) => x.plyoVariant)).toEqual(['upper', 'upper', 'lower', 'lower', 'lower', null, null])
    expect(s).toHaveLength(7)
    // Power-Typ fest (filtert), Richtung weich (nur Bonus).
    expect(s.every((x) => x.dimension === 'power_type' && x.softDimension === 'plyo_direction' && x.role === 'plyo')).toBe(true)
  })

  it('Core/Accessory +1 ab 75 Minuten, Optional ohne Dimension', () => {
    const blocks = [blk('core'), blk('accessory'), blk('optional')]
    const n = (m: number, bt: string) =>
      buildSlots(mkLayout([{ dow: 1, minutes: m, blocks }])).filter((x) => x.weekBlock === 'A' && x.blockType === bt)
    expect(n(60, 'core')).toHaveLength(BLOCK_SLOTS.core)
    expect(n(75, 'core')).toHaveLength(BLOCK_SLOTS.core + 1)
    expect(n(75, 'accessory')).toHaveLength(BLOCK_SLOTS.accessory + 1)
    expect(n(75, 'core')[0].dimension).toBe('core_plane')
    expect(n(75, 'accessory')[0].dimension).toBe('accessory_focus')
    const o = n(60, 'optional')
    expect(o).toHaveLength(BLOCK_SLOTS.optional)
    expect(o[0].dimension).toBeUndefined()
    expect(o[0].role).toBe('kuer')
  })

  it('Sprint-Slot nur bei carries_sprint_block', () => {
    const without = buildSlots(mkLayout([{ dow: 1, minutes: 40, blocks: [blk('core')] }]))
    expect(without.some((s) => s.role === 'sprint')).toBe(false)
    const withS = buildSlots(mkLayout([{ dow: 1, minutes: 40, sprint: true, blocks: [blk('core')] }])).filter((s) => s.weekBlock === 'A' && s.role === 'sprint')
    expect(withS).toHaveLength(1)
    expect(withS[0]).toMatchObject({ role: 'sprint', dimension: 'sprint_type', blockType: 'sprint' })
  })

  it('andere Blocktypen erzeugen keine Slots; quotaKey bleibt leer', () => {
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: [blk('warmup'), blk('conditioning'), blk('cooldown')] }]))
    expect(s).toHaveLength(0)
    const t = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: [strength([['hinge', 'normal']])] }]))
    expect(t.every((x) => x.quotaKey === undefined)).toBe(true)
  })

  it('Schlüssel sind eindeutig und folgen dem Format', () => {
    const layout = mkLayout([1, 4].map((dow) => ({
      dow, minutes: 90, sprint: dow === 4, blocks: [strength([['hinge', 'heavy'], ['pull_vertical', 'normal']]), blk('plyo', 'lower', 'heavy'), blk('core'), blk('accessory'), blk('optional')],
    })))
    const slots = buildSlots(layout)
    expect(new Set(slots.map((s) => s.key)).size).toBe(slots.length)
    expect(slots[0].key).toBe('A:1:lower_strength:0')
  })
})
