// Generator v3: Seitigkeit und Überkopf-Ziele der Kraft-Slots (18.12.). Pure.
// Unterkörper je Wochen-Block:
// - schwerer Slot beidbeinig (Ausnahme Knie ohne schwere Gewichte, s. lateralityPreferred),
// - ab 60 min: je Woche alle vier Muster (Knie/Hinge × beid-/einbeinig), soweit
//   Plätze da sind — beidbeinig je Muster zuerst, dann Gegenmuster-Slot einbeinig,
// - 30/45 min: beidbeinig vorn; ab 2 Unterkörper-Tagen wird einer einbeinig belegt.
// - Block B: was in Block A fehlt, hat Vorrang (18.12.) — über A und B alle vier Muster.
// Überkopf (sport_priorities strength_balance/overhead > 0): ein vertikaler
// Drück-Slot je Woche echt überkopf.
import type { WeekLayout } from '../week-layout'
import type { Slot } from './types'

export const SINGLE_LEG_MINUTES = 60

const LOWER_PATTERNS = ['knee_dominant', 'hinge'] as const
const LATERALITIES = ['bilateral', 'unilateral'] as const

export function withBalanceTargets(slots: Slot[], layout: WeekLayout, opts: { overhead: boolean }): Slot[] {
  const minutesOf = new Map(layout.placement.days.map((d) => [d.day_of_week, d.minutes]))
  const target = new Map<string, Partial<Pick<Slot, 'laterality' | 'overhead'>>>()
  const set = (s: Slot, v: Partial<Pick<Slot, 'laterality' | 'overhead'>>) => target.set(s.key, { ...target.get(s.key), ...v })
  const lateralityOf = (s: Slot) => target.get(s.key)?.laterality
  // Kombinationen Muster × Seitigkeit, die Block A fehlen (nur ab 60 min).
  let missingInA: Array<{ pattern: string; laterality: 'bilateral' | 'unilateral' }> = []

  for (const weekBlock of ['A', 'B'] as const) {
    const lower = slots.filter((s) => s.weekBlock === weekBlock && s.role === 'kraft' && s.blockType === 'lower_strength' && !s.extra)
    const days = [...new Set(lower.map((s) => s.dayOfWeek))].sort((a, b) => a - b)
    const long = (s: Slot) => (minutesOf.get(s.dayOfWeek) ?? 0) >= SINGLE_LEG_MINUTES
    const normal = (s: Slot) => s.emphasis !== 'heavy'

    for (const s of lower) if (s.emphasis === 'heavy') set(s, { laterality: 'bilateral' })
    // Gegenmuster: zweiter Platz eines Beintags mit zwei Mustern.
    const counters = new Set(days.flatMap((d) => {
      const ofDay = lower.filter((s) => s.dayOfWeek === d)
      const counter = ofDay.find((s) => s.index === 1)
      return ofDay.length === 2 && counter && long(counter) && normal(counter) ? [counter.key] : []
    }))
    const free = (s: Slot) => long(s) && normal(s) && !lateralityOf(s)
    if (lower.some(long)) {
      // Block B: zuerst die Kombinationen, die Block A fehlen (einbeinig lieber
      // auf dem Gegenmuster-Platz, beidbeinig lieber auf einem anderen).
      if (weekBlock === 'B') {
        for (const c of missingInA) {
          const ofPattern = lower.filter((s) => s.pattern === c.pattern && free(s))
          const pick = ofPattern.find((s) => counters.has(s.key) === (c.laterality === 'unilateral')) ?? ofPattern[0]
          if (pick) set(pick, { laterality: c.laterality })
        }
      }
      // Alle vier Muster je Woche (18.12.), beidbeinig hat Vorrang: je Muster zuerst
      // ein beidbeiniger Platz (lieber kein Gegenmuster-Platz), dann die Gegenmuster
      // einbeinig, dann je Muster ein einbeiniger Platz.
      for (const pattern of LOWER_PATTERNS) {
        if (lower.some((s) => s.pattern === pattern && lateralityOf(s) === 'bilateral')) continue
        const ofPattern = lower.filter((s) => s.pattern === pattern && free(s))
        const pick = ofPattern.find((s) => !counters.has(s.key)) ?? ofPattern[0]
        if (pick) set(pick, { laterality: 'bilateral' })
      }
      for (const s of lower) if (counters.has(s.key) && !lateralityOf(s)) set(s, { laterality: 'unilateral' })
      for (const pattern of LOWER_PATTERNS) {
        if (lower.some((s) => s.pattern === pattern && lateralityOf(s) === 'unilateral')) continue
        const pick = lower.find((s) => s.pattern === pattern && free(s))
        if (pick) set(pick, { laterality: 'unilateral' })
      }
      // Übrige freie Plätze: die seltenere Seitigkeit ihres Musters, Gleichstand beidbeinig.
      for (const s of lower.filter(free)) {
        const n = (l: string) => lower.filter((x) => x.pattern === s.pattern && lateralityOf(x) === l).length
        set(s, { laterality: n('unilateral') < n('bilateral') ? 'unilateral' : 'bilateral' })
      }
      if (weekBlock === 'A') {
        missingInA = LOWER_PATTERNS.flatMap((pattern) => LATERALITIES
          .filter((l) => !lower.some((s) => s.pattern === pattern && lateralityOf(s) === l))
          .map((laterality) => ({ pattern, laterality })))
      }
    }
    // 30/45 min: beidbeinig vorn, ab 2 Unterkörper-Tagen einer einbeinig.
    const short = lower.filter((s) => !long(s) && normal(s) && !lateralityOf(s))
    for (const s of short) set(s, { laterality: 'bilateral' })
    if (days.length >= 2 && !lower.some((s) => lateralityOf(s) === 'unilateral')) {
      // Bevorzugt ein Tag ohne schweren Unterkörper-Slot.
      const shortDays = [...new Set(short.map((s) => s.dayOfWeek))]
      const day = shortDays.find((d) => !lower.some((s) => s.dayOfWeek === d && s.emphasis === 'heavy')) ?? shortDays[0]
      for (const s of short) if (s.dayOfWeek === day) set(s, { laterality: 'unilateral' })
    }

    if (opts.overhead) {
      const vertical = slots.filter((s) => s.weekBlock === weekBlock && s.role === 'kraft' && s.pattern === 'push_vertical' && !s.extra)
      const pick = vertical.find((s) => s.emphasis !== 'heavy') ?? vertical[0]
      if (pick) set(pick, { overhead: true })
    }
  }
  return slots.map((s) => (target.has(s.key) ? { ...s, ...target.get(s.key) } : s))
}
