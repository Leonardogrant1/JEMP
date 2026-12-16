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

describe('spreadQuota: Nachlauf gegen Gier', () => {
  const mk = (specs: [number, number][], block: 'A' | 'B') => specs.map(([d, i]) => slot(block, d, i))

  it('Review-Beispiel {p:1,q:3,r:1}, 10 Slots: q 3/3, keine Doppelung am selben Tag', () => {
    const weights = { p: 1, q: 3, r: 1 }
    const counts = allocateQuota(weights, 10)
    expect(counts.q).toBe(6)
    const slots10 = [...mk([[2, 0], [5, 0], [6, 0], [6, 1]], 'A'), ...mk([[2, 0], [5, 0], [6, 0], [6, 1], [7, 0], [7, 1]], 'B')]
    const m = spreadQuota(slots10, counts, weights)
    const q = (b: string) => slots10.filter((s) => s.weekBlock === b && m.get(s.key) === 'q').length
    expect([q('A'), q('B')]).toEqual([3, 3])
    for (const b of ['A', 'B'])
      for (const d of [2, 5, 6, 7]) {
        const keys = slots10.filter((s) => s.weekBlock === b && s.dayOfWeek === d).map((s) => m.get(s.key))
        expect(new Set(keys).size).toBe(keys.length)
      }
  })

  // Test-Orakel: probiert alle Verteilungen durch und prüft, dass kein vermeidbarer (a)-Verstoß bleibt.
  const sameDayViolations = (slots: Slot[], assign: (s: Slot) => string) => {
    let n = 0
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++)
        if (slots[i].weekBlock === slots[j].weekBlock && slots[i].dayOfWeek === slots[j].dayOfWeek && assign(slots[i]) === assign(slots[j])) n++
    return n
  }
  const bruteMin = (slots: Slot[], counts: Record<string, number>) => {
    const rem = { ...counts }
    const cur: string[] = []
    let best = Infinity
    const rec = (i: number) => {
      if (i === slots.length) {
        best = Math.min(best, sameDayViolations(slots, (s) => cur[slots.indexOf(s)]))
        return
      }
      for (const k of Object.keys(rem)) {
        if (rem[k] === 0) continue
        rem[k]--; cur[i] = k; rec(i + 1); rem[k]++
      }
    }
    rec(0)
    return best
  }

  it('kein vermeidbarer Verstoß am selben Tag (feste Fälle gegen Brute-Force)', () => {
    const cases: { slots: Slot[]; counts: Record<string, number> }[] = [
      { slots: [...mk([[2, 0], [5, 0], [6, 0]], 'A'), ...mk([[2, 0], [5, 0], [6, 0], [6, 1]], 'B')], counts: { p: 1, q: 6 } },
      { slots: [...mk([[1, 0], [1, 1], [4, 0]], 'A'), ...mk([[1, 0], [4, 0], [4, 1]], 'B')], counts: { x: 3, y: 3 } },
      { slots: [...mk([[1, 0], [2, 0], [3, 0], [3, 1]], 'A'), ...mk([[1, 0], [2, 0], [3, 0], [3, 1]], 'B')], counts: { a: 4, b: 2, c: 2 } },
      { slots: [...mk([[2, 0], [5, 0], [6, 0]], 'A'), ...mk([[2, 0], [5, 0], [6, 0], [6, 1]], 'B')], counts: { p: 1, q: 4, r: 2 } },
      { slots: [...mk([[1, 0], [3, 0], [3, 1], [5, 0]], 'A'), ...mk([[1, 0], [1, 1], [3, 0], [5, 0]], 'B')], counts: { u: 3, v: 3, w: 2 } },
    ]
    for (const c of cases) {
      const weights = Object.fromEntries(Object.keys(c.counts).map((k) => [k, c.counts[k]]))
      const m = spreadQuota(c.slots, c.counts, weights)
      const tally: Record<string, number> = {}
      for (const v of m.values()) tally[v] = (tally[v] ?? 0) + 1
      expect(tally).toEqual(c.counts)
      expect(sameDayViolations(c.slots, (s) => m.get(s.key)!)).toBe(bruteMin(c.slots, c.counts))
    }
  })
})
