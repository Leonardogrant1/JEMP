// Generator v3: Kontingente (Spec 5.1). Pure Funktionen, keine IO.
import { circularDayDistance } from '../week-layout'
import type { Slot } from './types'

function byWeightThenKey(weights: Record<string, number>) {
  return (a: string, b: string) => (weights[b] - weights[a]) || (a < b ? -1 : a > b ? 1 : 0)
}

/**
 * Rechnet Prioritäts-Gewichte in Slot-Anzahlen um.
 * 1. Nur Schlüssel mit Gewicht ≥ 1; je 1 Slot (bei zu wenigen Slots die schwersten).
 * 2. Der Rest wird Hare-Niemeyer-weise so verteilt, dass die Gesamtzahl je Schlüssel
 *    möglichst nah an slotCount × Gewicht / Gewichtssumme liegt (Mindest-1 bereits
 *    angerechnet). Gleichstand der Reste: Gewicht, dann alphabetisch.
 * Rechnet ganzzahlig, damit Gleichstände exakt erkannt werden.
 */
export function allocateQuota(weights: Record<string, number>, slotCount: number): Record<string, number> {
  const keys = Object.keys(weights).filter((k) => weights[k] >= 1).sort(byWeightThenKey(weights))
  const result: Record<string, number> = {}
  if (slotCount <= 0 || keys.length === 0) return result

  if (slotCount <= keys.length) {
    for (const k of keys.slice(0, slotCount)) result[k] = 1
    return result
  }

  for (const k of keys) result[k] = 1
  const rest = slotCount - keys.length
  const total = keys.reduce((s, k) => s + weights[k], 0)
  // Sollanteil über dem Mindest-1, mit Nenner `total`: max(0, N·w − total)
  const num: Record<string, number> = {}
  for (const k of keys) num[k] = Math.max(0, slotCount * weights[k] - total)
  const denom = keys.reduce((s, k) => s + num[k], 0)

  let given = 0
  const remainders: { key: string; rem: number }[] = []
  for (const k of keys) {
    const scaled = num[k] * rest
    const whole = Math.floor(scaled / denom)
    result[k] += whole
    given += whole
    remainders.push({ key: k, rem: scaled - whole * denom })
  }
  const order = byWeightThenKey(weights)
  remainders.sort((a, b) => (b.rem - a.rem) || order(a.key, b.key))
  for (let i = 0; given < rest; i++, given++) result[remainders[i % remainders.length].key] += 1
  return result
}

const isNeighbor = (a: number, b: number) => circularDayDistance(a, b) === 1 || circularDayDistance(b, a) === 1

/**
 * Verteilt die Kontingente über die Slots (slot.key → Schlüssel).
 * Slots in Reihenfolge (weekBlock, dayOfWeek, index); jeder bekommt den Schlüssel mit dem
 * größten Restbedarf, der (a) nicht am selben Tag, (b) nicht an einem Nachbartag und
 * (c) im Wochen-Block unter ceil(Gesamt/2) bleibt. Erst (c), dann (b) werden fallengelassen.
 * Danach tauscht ein deterministischer Nachlauf Slots, um vermeidbare Verstöße abzubauen.
 * Annahme: Σcounts = slots.length (sonst bleiben Slots leer bzw. Bedarf übrig).
 */
export function spreadQuota(
  slots: Slot[],
  counts: Record<string, number>,
  weights: Record<string, number>,
): Map<string, string> {
  const ordered = [...slots].sort(
    (a, b) => (a.weekBlock < b.weekBlock ? -1 : a.weekBlock > b.weekBlock ? 1 : 0) || a.dayOfWeek - b.dayOfWeek || a.index - b.index,
  )
  const remaining: Record<string, number> = { ...counts }
  const placed: { key: string; weekBlock: string; day: number }[] = []
  const order = byWeightThenKey(weights)
  const out = new Map<string, string>()

  for (const s of ordered) {
    const open = Object.keys(remaining).filter((k) => remaining[k] > 0)
    if (open.length === 0) break
    const sameBlock = (k: string) => placed.filter((p) => p.key === k && p.weekBlock === s.weekBlock)
    const okA = (k: string) => !sameBlock(k).some((p) => p.day === s.dayOfWeek)
    const okB = (k: string) => !sameBlock(k).some((p) => isNeighbor(p.day, s.dayOfWeek))
    const okC = (k: string) => sameBlock(k).length < Math.ceil((counts[k] ?? 0) / 2)

    const tiers = [
      (k: string) => okA(k) && okB(k) && okC(k),
      (k: string) => okA(k) && okB(k),
      (k: string) => okA(k),
      () => true,
    ]
    let pool = open
    for (const t of tiers) {
      const f = open.filter(t)
      if (f.length > 0) { pool = f; break }
    }
    pool.sort((a, b) => (remaining[b] - remaining[a]) || order(a, b))
    const pick = pool[0]
    out.set(s.key, pick)
    remaining[pick] -= 1
    placed.push({ key: pick, weekBlock: s.weekBlock, day: s.dayOfWeek })
  }
  improveBySwaps(ordered, out)
  return out
}

type Cost = [number, number, number]

/** Kosten einer Belegung, lexikografisch: (a) gleicher Tag, (b) Nachbartag, (c) A/B-Ungleichgewicht. */
function assignmentCost(slots: Slot[], assign: Map<string, string>): Cost {
  let a = 0, b = 0
  const perKey = new Map<string, { A: number; B: number }>()
  for (let i = 0; i < slots.length; i++) {
    const ki = assign.get(slots[i].key)
    if (ki === undefined) continue
    const c = perKey.get(ki) ?? { A: 0, B: 0 }
    c[slots[i].weekBlock] += 1
    perKey.set(ki, c)
    for (let j = i + 1; j < slots.length; j++) {
      if (slots[j].weekBlock !== slots[i].weekBlock || assign.get(slots[j].key) !== ki) continue
      if (slots[j].dayOfWeek === slots[i].dayOfWeek) a++
      else if (isNeighbor(slots[i].dayOfWeek, slots[j].dayOfWeek)) b++
    }
  }
  let bal = 0
  for (const c of perKey.values()) bal += Math.abs(c.A - c.B)
  return [a, b, bal]
}

const lessCost = (x: Cost, y: Cost) => (x[0] !== y[0] ? x[0] < y[0] : x[1] !== y[1] ? x[1] < y[1] : x[2] < y[2])

/**
 * Deterministischer Nachlauf gegen die Gier des ersten Durchgangs: tauscht die Schlüssel zweier
 * Slots, solange das die Kosten (a) vor (b) vor A/B-Balance senkt. Ein Tausch erhält die Summe je Schlüssel.
 */
function improveBySwaps(ordered: Slot[], assign: Map<string, string>): void {
  let best = assignmentCost(ordered, assign)
  for (let improved = true; improved; ) {
    improved = false
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const ki = assign.get(ordered[i].key)
        const kj = assign.get(ordered[j].key)
        if (ki === undefined || kj === undefined || ki === kj) continue
        assign.set(ordered[i].key, kj)
        assign.set(ordered[j].key, ki)
        const c = assignmentCost(ordered, assign)
        if (lessCost(c, best)) {
          best = c
          improved = true
        } else {
          assign.set(ordered[i].key, ki)
          assign.set(ordered[j].key, kj)
        }
      }
    }
  }
}
