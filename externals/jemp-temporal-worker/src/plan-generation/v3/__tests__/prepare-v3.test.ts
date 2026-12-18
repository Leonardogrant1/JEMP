import { describe, expect, it } from 'vitest'
import {
  buildPreviousPlan, capSwingPerDay, conditioningFormatsByDay, fallbackOrderOf, isQuickRegen, loadClassForDay, quotasForSlots, usableRoles,
} from '../prepare-v3'
import type { Slot } from '../types'
import { ex } from './helpers'

const DAY = 24 * 60 * 60 * 1000
const now = new Date('2026-12-16T12:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString()

describe('isQuickRegen', () => {
  it('3 Tage alt mit abgeschlossener Session → true', () => {
    expect(isQuickRegen({ created_at: ago(3), hasCompletedSession: true }, now)).toBe(true)
  })
  it('10 Tage alt ohne abgeschlossene Session → true', () => {
    expect(isQuickRegen({ created_at: ago(10), hasCompletedSession: false }, now)).toBe(true)
  })
  it('10 Tage alt mit abgeschlossener Session → false', () => {
    expect(isQuickRegen({ created_at: ago(10), hasCompletedSession: true }, now)).toBe(false)
  })
  it('kein voriger Plan → false', () => {
    expect(isQuickRegen(null, now)).toBe(false)
  })
})

describe('buildPreviousPlan', () => {
  it('ohne vorigen Plan → null', () => {
    expect(buildPreviousPlan(null, [], now)).toBeNull()
  })

  it('Slot-Schlüssel → Slug, schwere Zeilen → Muster → Slug', () => {
    const prev = buildPreviousPlan({ created_at: ago(10), hasCompletedSession: true }, [
      { slot_key: 'A:1:lower_strength:0', assigned_pattern: 'knee_dominant', pattern_emphasis: 'heavy', slug: 'back_squat' },
      { slot_key: 'A:1:plyo:0', assigned_pattern: null, pattern_emphasis: null, slug: 'box_jump' },
      { slot_key: 'B:1:plyo:0', assigned_pattern: null, pattern_emphasis: null, slug: 'broad_jump' },
    ], now)
    expect(prev).toEqual({
      quick: false,
      slugBySlotKey: { 'A:1:lower_strength:0': 'back_squat', 'A:1:plyo:0': 'box_jump', 'B:1:plyo:0': 'broad_jump' },
      heavySlugByPattern: { knee_dominant: 'back_squat' },
    })
  })

  it('Altplan ohne slot_key: leere Map, schwerer Slot über assigned_pattern', () => {
    const prev = buildPreviousPlan({ created_at: ago(2), hasCompletedSession: false }, [
      { slot_key: null, assigned_pattern: 'hinge', pattern_emphasis: 'heavy', slug: 'deadlift' },
      { slot_key: null, assigned_pattern: 'hinge', pattern_emphasis: 'normal', slug: 'rdl' },
      { slot_key: null, assigned_pattern: null, pattern_emphasis: null, slug: null },
    ], now)
    expect(prev).toEqual({ quick: true, slugBySlotKey: {}, heavySlugByPattern: { hinge: 'deadlift' } })
  })

  it('mehrere schwere Slugs je Muster: deterministisch der zum kleinsten Slot-Schlüssel', () => {
    const prev = buildPreviousPlan({ created_at: ago(10), hasCompletedSession: true }, [
      { slot_key: 'A:4:lower_strength:0', assigned_pattern: 'hinge', pattern_emphasis: 'heavy', slug: 'trap_bar_deadlift' },
      { slot_key: 'A:1:lower_strength:0', assigned_pattern: 'hinge', pattern_emphasis: 'heavy', slug: 'deadlift' },
    ], now)
    expect(prev!.heavySlugByPattern).toEqual({ hinge: 'deadlift' })
  })
})

describe('loadClassForDay', () => {
  const slugById = new Map([['e-bb', 'barbell'], ['e-db', 'dumbbell'], ['e-bench', 'bench']])
  it('höchste Klasse unter dem am Tag nutzbaren Equipment', () => {
    expect(loadClassForDay(['e-bb', 'e-db'], new Set(['e-bb', 'e-db']), slugById)).toBe(3)
    expect(loadClassForDay(['e-bb', 'e-db'], new Set(['e-db']), slugById)).toBe(2)
  })
  it('nur Hilfsgerät oder nichts nutzbar → 1', () => {
    expect(loadClassForDay(['e-bench'], new Set(['e-bench']), slugById)).toBe(1)
    expect(loadClassForDay(['e-bb'], new Set(), slugById)).toBe(1)
    expect(loadClassForDay([], new Set(['e-bb']), slugById)).toBe(1)
  })
})

describe('usableRoles', () => {
  it('streicht Rollen ohne Dosierungsregel im Block der Rolle', () => {
    const e = ex({ slug: 'plank', roles: ['core', 'cooldown'] })
    expect(usableRoles(e, { isDosable: (block) => block !== 'core', allowMaxVelocity: true })).toEqual(['cooldown'])
  })
  it('Kraft wird im Block der Körperhälfte geprüft', () => {
    const e = ex({ slug: 'bench_press', roles: ['kraft'], strength_pattern: 'push_horizontal' })
    const blocks: string[] = []
    usableRoles(e, { isDosable: (block) => { blocks.push(block); return true }, allowMaxVelocity: true })
    expect(blocks).toEqual(['upper_strength'])
  })
  it('max_velocity verliert die Sprint-Rolle ohne Freigabe', () => {
    const e = ex({ slug: 'flying_30', roles: ['sprint', 'cod'], sprint_type: 'max_velocity' })
    expect(usableRoles(e, { isDosable: () => true, allowMaxVelocity: false })).toEqual(['cod'])
    expect(usableRoles(e, { isDosable: () => true, allowMaxVelocity: true })).toEqual(['sprint', 'cod'])
  })
})

describe('fallbackOrderOf', () => {
  it('nur Gewicht ≥ 1, absteigend, Gleichstand alphabetisch', () => {
    expect(fallbackOrderOf({ vertical: 2, horizontal: 3, lateral: 0, rotational: 2 })).toEqual(['horizontal', 'rotational', 'vertical'])
  })
})

describe('conditioningFormatsByDay', () => {
  it('übernimmt gültige Formate, unbekannte → Note statt Fallback', () => {
    const { formats, notes } = conditioningFormatsByDay(new Map([[2, 'rounds'], [5, 'tabata']]), 'A')
    expect([...formats]).toEqual([[2, 'rounds']])
    expect(notes).toEqual(['A Tag 5: Konditions-Format tabata unbekannt — Format aus dem v2-Builder'])
  })
})

describe('quotasForSlots', () => {
  const slot = (over: Partial<Slot> & Pick<Slot, 'key' | 'weekBlock' | 'dayOfWeek'>): Slot => ({
    role: 'plyo', blockType: 'plyo', index: 0, ...over,
  })

  it('Plyo-Richtungen über A+B verteilt, Ebenen getrennt je Musterfamilie', () => {
    const slots: Slot[] = [
      slot({ key: 'A:1:plyo:0', weekBlock: 'A', dayOfWeek: 1, dimension: 'plyo_direction' }),
      slot({ key: 'B:1:plyo:0', weekBlock: 'B', dayOfWeek: 1, dimension: 'plyo_direction' }),
      slot({ key: 'A:1:lower_strength:0', weekBlock: 'A', dayOfWeek: 1, role: 'kraft', blockType: 'lower_strength', pattern: 'knee_dominant', emphasis: 'normal', dimension: 'strength_plane' }),
      slot({ key: 'A:3:upper_strength:0', weekBlock: 'A', dayOfWeek: 3, role: 'kraft', blockType: 'upper_strength', pattern: 'push_horizontal', emphasis: 'normal', dimension: 'strength_plane' }),
      slot({ key: 'A:5:lower_strength:0', weekBlock: 'A', dayOfWeek: 5, role: 'kraft', blockType: 'lower_strength', pattern: 'knee_dominant', emphasis: 'heavy' }),
    ]
    const weights: Record<string, number> = {
      'plyo_direction|vertical': 3, 'plyo_direction|horizontal': 0, 'plyo_direction|lateral': 1, 'plyo_direction|rotational': 0,
      'strength_plane|knee_dominant:sagittal': 0, 'strength_plane|knee_dominant:frontal': 2, 'strength_plane|knee_dominant:transverse': 0,
      'strength_plane|push:sagittal': 3, 'strength_plane|push:frontal': 0, 'strength_plane|push:transverse': 0,
    }
    const { quotaBySlot, planeTargetBySlot } = quotasForSlots(slots, (d, k) => weights[`${d}|${k}`] ?? 0)
    expect(new Set([quotaBySlot.get('A:1:plyo:0'), quotaBySlot.get('B:1:plyo:0')])).toEqual(new Set(['vertical', 'lateral']))
    // Ebenen landen nur in planeTargetBySlot, nicht als Kontingent-Schlüssel.
    expect(quotaBySlot.has('A:1:lower_strength:0')).toBe(false)
    expect(planeTargetBySlot.get('A:1:lower_strength:0')).toBe('frontal')
    expect(planeTargetBySlot.get('A:3:upper_strength:0')).toBe('sagittal')
    expect(planeTargetBySlot.has('A:5:lower_strength:0')).toBe(false)
  })

  it('Fußball-Gewichte (swing 1, max_jump 2, quick_feet 3): Schwung 1× je Woche, jeder Tag mit Sprung, nie zweimal dieselbe Art am Tag', () => {
    const slots: Slot[] = []
    for (const weekBlock of ['A', 'B'] as const) {
      for (const dayOfWeek of [1, 3, 5]) {
        for (const index of [0, 1]) {
          slots.push(slot({ key: `${weekBlock}:${dayOfWeek}:plyo:${index}`, weekBlock, dayOfWeek, index, dimension: 'power_type', plyoVariant: 'lower' }))
        }
      }
    }
    const weights: Record<string, number> = { 'power_type|swing': 1, 'power_type|max_jump': 2, 'power_type|quick_feet': 3 }
    const { quotaBySlot } = quotasForSlots(slots, (d, k) => weights[`${d}|${k}`] ?? 0)
    const kinds = slots.map((s) => quotaBySlot.get(s.key))
    expect(kinds.filter((k) => k === 'swing')).toHaveLength(2)
    expect(kinds.filter((k) => k === 'max_jump')).toHaveLength(4)
    expect(kinds.filter((k) => k === 'quick_feet')).toHaveLength(6)
    for (const wb of ['A', 'B']) {
      expect(kinds.filter((k, i) => k === 'swing' && slots[i].weekBlock === wb)).toHaveLength(1)
      for (const d of [1, 3, 5]) {
        const day = [0, 1].map((i) => quotaBySlot.get(`${wb}:${d}:plyo:${i}`))
        expect(day[0]).not.toBe(day[1])
      }
    }
  })

  it('capSwingPerDay: höchstens ein Schwung je Plyo-Tag, Rest an die schwerere Sprung-Art', () => {
    const slots = [1, 2].flatMap((d) => [0, 1].map((index) =>
      slot({ key: `A:${d}:plyo:${index}`, weekBlock: 'A', dayOfWeek: d, index, dimension: 'power_type' })))
    expect(capSwingPerDay({ swing: 3, max_jump: 1 }, slots, { swing: 3, max_jump: 2, quick_feet: 1 }))
      .toEqual({ swing: 2, max_jump: 2 })
    expect(capSwingPerDay({ swing: 2, quick_feet: 2 }, slots, { swing: 3, max_jump: 1, quick_feet: 2 }))
      .toEqual({ swing: 2, quick_feet: 2 })
  })

  it('Oberkörper-Plyo: Rotation auch auf Sprung-Plätzen (18.12.)', () => {
    const upper = (dayOfWeek: number, index: number): Slot => slot({
      key: `A:${dayOfWeek}:plyo:${index}`, weekBlock: 'A', dayOfWeek, index,
      dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: 'upper',
    })
    const slots = [upper(1, 0), upper(1, 1)]
    const weights: Record<string, number> = { 'power_type|max_jump': 3, 'plyo_direction|rotational': 3, 'plyo_direction|horizontal': 1 }
    const { quotaBySlot, softTargetBySlot } = quotasForSlots(slots, (d, k) => weights[`${d}|${k}`] ?? 0)
    expect(slots.every((s) => quotaBySlot.get(s.key) === 'max_jump')).toBe(true)
    expect(slots.map((s) => softTargetBySlot.get(s.key))).toContain('rotational')
  })
  it('Power-Art fest, Richtung danach: max_jump 2 / swing 1 über 4 Plyo-Slots ergibt mehr max_jump als swing', () => {
    const plyoSlot = (weekBlock: 'A' | 'B', dayOfWeek: number, index: number): Slot => slot({
      key: `${weekBlock}:${dayOfWeek}:plyo:${index}`, weekBlock, dayOfWeek, index,
      dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: 'lower',
    })
    const slots = [plyoSlot('A', 1, 0), plyoSlot('A', 4, 0), plyoSlot('B', 1, 0), plyoSlot('B', 4, 0)]
    const weights: Record<string, number> = {
      'power_type|max_jump': 2, 'power_type|swing': 1,
      'plyo_direction|vertical': 2, 'plyo_direction|horizontal': 2, 'plyo_direction|lateral': 2, 'plyo_direction|rotational': 3,
    }
    const { quotaBySlot, softTargetBySlot } = quotasForSlots(slots, (d, k) => weights[`${d}|${k}`] ?? 0)
    const power = slots.map((s) => quotaBySlot.get(s.key))
    expect(power.filter((k) => k === 'max_jump')).toHaveLength(3)
    expect(power.filter((k) => k === 'swing')).toHaveLength(1)
    // Richtung nach der Power-Art (18.12.): Rotation nur auf dem Schwung-Platz,
    // die Sprung-Plätze teilen sich vertical/horizontal/lateral.
    const swingSlot = slots.find((s) => quotaBySlot.get(s.key) === 'swing')!
    expect(softTargetBySlot.get(swingSlot.key)).toBe('rotational')
    expect(new Set(slots.filter((s) => s !== swingSlot).map((s) => softTargetBySlot.get(s.key)))).toEqual(new Set(['vertical', 'horizontal', 'lateral']))
    expect([...quotaBySlot.values()].some((k) => ['vertical', 'horizontal', 'lateral', 'rotational'].includes(k))).toBe(false)
  })
})
