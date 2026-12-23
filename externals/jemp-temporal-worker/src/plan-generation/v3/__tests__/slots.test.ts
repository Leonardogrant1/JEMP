import { describe, it, expect } from 'vitest'
import { blocksForWeekBlock, buildSlots, BLOCK_SLOTS, plyoCapForLevel } from '../slots'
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
      dow, minutes: 60, blocks: [strength([['knee_dominant', 'heavy'], ['hinge', 'normal']]), blk('plyo', 'lower'), blk('core'), blk('accessory'), blk('optional')],
    })))
    const slots = buildSlots(layout)
    const strip = (b: string) => slots.filter((s) => s.weekBlock === b).map(({ key, weekBlock, ...r }) => r)
    expect(strip('A').length).toBeGreaterThan(0)
    expect(strip('A')).toEqual(strip('B'))
  })

  it('Basis ohne leichten Slot, auch bei 90 Minuten (Ergänzungen vergibt das Auffüllen)', () => {
    const b = () => [strength([['hinge', 'heavy'], ['push_vertical', 'normal']])]
    const c = buildSlots(mkLayout([{ dow: 1, minutes: 90, blocks: b() }])).filter((s) => s.weekBlock === 'A')
    expect(c.map((s) => s.emphasis)).toEqual(['heavy', 'normal'])
    expect(c.map((x) => x.dimension)).toEqual([undefined, 'strength_plane'])
  })

  it('kein leichter Slot ohne schweres Muster', () => {
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 90, blocks: [strength([['hinge', 'normal']])] }]))
    expect(s.filter((x) => x.emphasis === 'light')).toHaveLength(0)
  })

  it('Plyo-Obergrenze nach Level: Einsteiger 2, Mittel 3, Fortgeschritten 4', () => {
    expect([plyoCapForLevel(10), plyoCapForLevel(29), plyoCapForLevel(30), plyoCapForLevel(59), plyoCapForLevel(60)]).toEqual([2, 2, 3, 3, 4])
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: [blk('plyo', 'lower', 'heavy')] }]), () => 2)
      .filter((x) => x.weekBlock === 'A')
    expect(s).toHaveLength(2)
  })

  it('Plyo: Variante, Dimension, +1 bei heavy', () => {
    const s = buildSlots(mkLayout([{ dow: 1, minutes: 60, blocks: [blk('plyo', 'upper'), blk('plyo', 'lower', 'heavy'), blk('plyo', 'maximal')] }]))
      .filter((x) => x.weekBlock === 'A')
    expect(s.map((x) => x.plyoVariant)).toEqual(['upper', 'upper', 'lower', 'lower', 'lower', null, null])
    expect(s).toHaveLength(7)
    // Power-Typ fest (filtert), Richtung weich (nur Bonus).
    expect(s.every((x) => x.dimension === 'power_type' && x.softDimension === 'plyo_direction' && x.role === 'plyo')).toBe(true)
  })

  it('Core/Accessory je ein Platz unabhängig von der Dauer, Optional ohne Dimension', () => {
    const blocks = [blk('core'), blk('accessory'), blk('optional')]
    const n = (m: number, bt: string) =>
      buildSlots(mkLayout([{ dow: 1, minutes: m, blocks }])).filter((x) => x.weekBlock === 'A' && x.blockType === bt)
    expect(n(60, 'core')).toHaveLength(BLOCK_SLOTS.core)
    expect(n(90, 'core')).toHaveLength(BLOCK_SLOTS.core)
    expect(n(90, 'accessory')).toHaveLength(BLOCK_SLOTS.accessory)
    expect(n(90, 'core')[0].dimension).toBe('core_plane')
    expect(n(90, 'accessory')[0].dimension).toBe('accessory_focus')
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

  it('B tauscht Hinge↔Knie im normalen Ein-Muster-Block, der schwere bleibt', () => {
    const layout = mkLayout([
      { dow: 2, minutes: 60, blocks: [strength([['hinge', 'heavy'], ['knee_dominant', 'normal']])] },
      { dow: 4, minutes: 60, blocks: [strength([['knee_dominant', 'normal']])] },
      { dow: 6, minutes: 60, blocks: [strength([['knee_dominant', 'heavy'], ['hinge', 'normal']])] },
    ])
    const pat = (wb: 'A' | 'B') => buildSlots(layout).filter((s) => s.weekBlock === wb).map((s) => `${s.dayOfWeek}:${s.pattern}:${s.emphasis}`)
    // A 2:3 → B 3:2, über den Plan 1:1
    expect(pat('A')).toEqual(['2:hinge:heavy', '2:knee_dominant:normal', '4:knee_dominant:normal', '6:knee_dominant:heavy', '6:hinge:normal'])
    expect(pat('B')).toEqual(['2:hinge:heavy', '2:knee_dominant:normal', '4:hinge:normal', '6:knee_dominant:heavy', '6:hinge:normal'])
    // Die Blöcke für Titel/Unterzeile tauschen genauso.
    expect(blocksForWeekBlock(layout, 4, 'B')[0].patterns).toEqual([{ pattern: 'hinge', emphasis: 'normal' }])
    expect(blocksForWeekBlock(layout, 4, 'A')[0].patterns).toEqual([{ pattern: 'knee_dominant', emphasis: 'normal' }])
  })

  it('A schon ausgeglichen: B tauscht nichts; schwerer Ein-Muster-Block bleibt, wenn beide Muster da sind', () => {
    const layout = mkLayout([
      { dow: 2, minutes: 60, blocks: [strength([['hinge', 'heavy']])] },
      { dow: 4, minutes: 60, blocks: [strength([['knee_dominant', 'normal']])] },
    ])
    const pat = (wb: 'A' | 'B') => buildSlots(layout).filter((s) => s.weekBlock === wb).map((s) => s.pattern)
    expect(pat('B')).toEqual(pat('A'))
    const heavyOnly = mkLayout([
      { dow: 2, minutes: 60, blocks: [strength([['hinge', 'heavy']])] },
      { dow: 4, minutes: 60, blocks: [strength([['hinge', 'heavy'], ['knee_dominant', 'normal']])] },
    ])
    expect(buildSlots(heavyOnly).filter((s) => s.weekBlock === 'B').map((s) => s.pattern)).toEqual(['hinge', 'hinge', 'knee_dominant'])
  })

  it('fehlt dem Plan ein Muster ganz, bleibt der schwere Slot trotzdem gleich (23.12.)', () => {
    // 1×/Woche, ein schwerer Hinge-Block: dieselbe schwere Übung über alle 4 Wochen.
    const layout = mkLayout([{ dow: 2, minutes: 30, blocks: [strength([['hinge', 'heavy']])] }])
    const pat = (wb: 'A' | 'B') => buildSlots(layout).filter((s) => s.weekBlock === wb).map((s) => `${s.pattern}:${s.emphasis}`)
    expect(pat('A')).toEqual(['hinge:heavy'])
    expect(pat('B')).toEqual(['hinge:heavy'])
    expect(blocksForWeekBlock(layout, 2, 'B')[0].patterns).toEqual([{ pattern: 'hinge', emphasis: 'heavy' }])
  })

  it('fehlt ein Muster ganz, tauscht B nur den normalen Ein-Muster-Block, nie den schweren (23.12.)', () => {
    const layout = mkLayout([
      { dow: 2, minutes: 60, blocks: [strength([['hinge', 'heavy']])] },
      { dow: 4, minutes: 60, blocks: [strength([['hinge', 'normal']])] },
      { dow: 6, minutes: 60, blocks: [strength([['hinge', 'normal']])] },
    ])
    const pat = (wb: 'A' | 'B') => buildSlots(layout).filter((s) => s.weekBlock === wb).map((s) => `${s.dayOfWeek}:${s.pattern}:${s.emphasis}`)
    expect(pat('B')).toEqual(['2:hinge:heavy', '4:knee_dominant:normal', '6:hinge:normal'])
  })
})
