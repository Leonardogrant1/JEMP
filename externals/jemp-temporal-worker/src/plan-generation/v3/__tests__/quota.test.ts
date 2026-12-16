import { describe, it, expect } from 'vitest'
import { allocateQuota, spreadQuota } from '../quota'
import type { Slot } from '../types'

const slot = (weekBlock: 'A' | 'B', dayOfWeek: number, index = 0): Slot => ({
  key: `${weekBlock}:${dayOfWeek}:plyo:${index}`,
  role: 'plyo',
  weekBlock,
  dayOfWeek,
  blockType: 'plyo',
  index,
})

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)

describe('allocateQuota', () => {
  it('Basketball 12 Plyo-Slots', () => {
    const r = allocateQuota({ vertical: 3, horizontal: 2, lateral: 2, rotational: 1 }, 12)
    expect(sum(r)).toBe(12)
    expect(r).toEqual({ vertical: 5, horizontal: 3, lateral: 3, rotational: 1 })
  })

  it('min-1 bei wenigen Slots', () => {
    const r = allocateQuota({ a: 3, b: 2, c: 1, d: 1 }, 3)
    expect(r).toEqual({ a: 1, b: 1, c: 1 })
  })

  it('Gewicht 0 bekommt nie einen Slot', () => {
    const r = allocateQuota({ a: 3, b: 0, c: 1 }, 8)
    expect(r.b ?? 0).toBe(0)
    expect(sum(r)).toBe(8)
  })

  it('0 Slots → leeres Ergebnis', () => {
    expect(allocateQuota({ a: 3, b: 1 }, 0)).toEqual({})
  })
})

describe('spreadQuota', () => {
  const slots = [slot('A', 1), slot('A', 3), slot('B', 1), slot('B', 3)]
  const weights = { x: 2, y: 2 }

  it('Schlüssel mit 2 Slots → je 1 in A und B', () => {
    const m = spreadQuota(slots, { x: 2, y: 2 }, weights)
    for (const k of ['x', 'y']) {
      const inA = slots.filter((s) => s.weekBlock === 'A' && m.get(s.key) === k).length
      const inB = slots.filter((s) => s.weekBlock === 'B' && m.get(s.key) === k).length
      expect([inA, inB]).toEqual([1, 1])
    }
  })

  it('nie zweimal derselbe Schlüssel am selben Tag, wenn vermeidbar', () => {
    const two = [slot('A', 1, 0), slot('A', 1, 1), slot('A', 4, 0), slot('A', 4, 1)]
    const m = spreadQuota(two, { x: 2, y: 2 }, weights)
    for (const day of [1, 4]) {
      const keys = two.filter((s) => s.dayOfWeek === day).map((s) => m.get(s.key))
      expect(new Set(keys).size).toBe(2)
    }
  })

  it('deterministisch', () => {
    const a = spreadQuota(slots, { x: 2, y: 2 }, weights)
    const b = spreadQuota(slots, { x: 2, y: 2 }, weights)
    expect([...a.entries()]).toEqual([...b.entries()])
  })
})
