// Generator v3: deterministische Übungsauswahl für alle Slots (Spec 5.2, 5.2a, §3.5). Pure.
// Reihenfolge: schwere Slots je Muster (gelten in A und B), dann Block A, dann Block B.
import { exerciseFamily } from '../v2/week-variation'
import { fillsSlot, withinRoleLevel } from './candidates'
import { pickBest, type ScoreContext } from './score'
import type { PriorityDimension, Selection, Slot, SlotSpec, V3Exercise, WeekBlock } from './types'
export type PreviousPlan = {
  /** Vorheriger Plan war ein schnelles Neu-Generieren-Ziel (Spec 5.2a). */
  quick: boolean
  slugBySlotKey: Record<string, string>
  heavySlugByPattern: Record<string, string>
}

export type SelectInput = {
  slots: Slot[]
  /** slot.key → Kontingent-Schlüssel (spreadQuota). */
  quotaBySlot: Map<string, string>
  /** Schlüssel der Dimension, Gewicht absteigend, nur Gewicht ≥ 1. */
  fallbackOrder: (dimension: PriorityDimension) => string[]
  /** Gefilterter Katalog des Tages (is_live, Ort/Equipment, Verletzung, Sport-Gate). */
  poolForDay: (dow: number) => V3Exercise[]
  planeTargetBySlot: Map<string, string | null>
  userId: string
  planCount: number
  previous: PreviousPlan | null
}

/** Kandidaten ohne Ausschlüsse: Rolle/Schlüssel, Tages-Pool, Level je Rolle. */
function baseCandidates(pool: V3Exercise[], spec: SlotSpec): V3Exercise[] {
  return pool.filter((ex) => fillsSlot(ex, spec) && withinRoleLevel(ex, spec.role, ex.user_level))
}

const topLoadClass = (cands: V3Exercise[]): 1 | 2 | 3 =>
  cands.reduce<1 | 2 | 3>((top, ex) => (ex.load_class > top ? ex.load_class : top), 1)

/** Erster Schlüssel mit Kandidaten: eigener, dann fallbackOrder, dann ohne Schlüssel. */
function resolveKey(
  slot: Slot,
  pool: V3Exercise[],
  input: SelectInput,
  notes: string[],
): { spec: Slot; cands: V3Exercise[]; fallbackFrom: string | null } {
  const key = input.quotaBySlot.get(slot.key) ?? slot.quotaKey
  const specFor = (k: string | undefined): Slot => {
    const spec: Slot = { ...slot, quotaKey: k }
    if (k === undefined) delete spec.quotaKey
    return spec
  }
  const own = baseCandidates(pool, specFor(key))
  if (own.length > 0 || key === undefined || !slot.dimension) return { spec: specFor(key), cands: own, fallbackFrom: null }

  const options: Array<string | undefined> = [...input.fallbackOrder(slot.dimension).filter((k) => k !== key), undefined]
  for (const k of options) {
    const cands = baseCandidates(pool, specFor(k))
    if (cands.length === 0) continue
    notes.push(`Tag ${slot.dayOfWeek}: ${slot.dimension} ${key} ohne Kandidaten → ${k ?? 'ohne Schlüssel'}`)
    return { spec: specFor(k), cands, fallbackFrom: key }
  }
  // Auch ohne Schlüssel nichts: keine Fallback-Note, der Aufrufer schreibt die null-Note.
  return { spec: specFor(undefined), cands: [], fallbackFrom: key }
}

/** Ausschlüsse „sofern Alternativen da sind“: erst beide, dann Familien-Dedupe
 *  gelockert, dann schwere Übungen zugelassen. */
function withExclusions(cands: V3Exercise[], heavySlugs: Set<string>, usedFamilies: Set<string>): V3Exercise[] {
  const noHeavy = cands.filter((ex) => !heavySlugs.has(ex.slug))
  const fresh = noHeavy.filter((ex) => !usedFamilies.has(exerciseFamily(ex.slug)))
  if (fresh.length > 0) return fresh
  if (noHeavy.length > 0) return noHeavy
  return cands
}

export function selectPlan(input: SelectInput): { selections: Selection[]; notes: string[] } {
  const notes: string[] = []
  const bySlotKey = new Map<string, Selection>()
  const previous = input.previous
  const ctxBase = (slot: Slot): Omit<ScoreContext, 'topLoadClass' | 'heavy' | 'usedInA' | 'lastPlanSlug'> => ({
    quickRegen: previous?.quick ?? false,
    planeTarget: input.planeTargetBySlot.get(slot.key) ?? null,
  })

  // 1. Schwere Slots: einmal je Muster für den ganzen Plan, gleich in A und B.
  //    Zuerst eine Übung für alle Tage des Musters (Schnittmenge der Tages-Pools).
  //    Ist die leer (z. B. Gym- und Home-Tag), wird je Gruppe von Tagen mit
  //    gleicher Kandidatenmenge gewählt.
  const heavyByPattern = new Map<string, Slot[]>()
  for (const s of input.slots) {
    if (s.emphasis !== 'heavy' || !s.pattern) continue
    heavyByPattern.set(s.pattern, [...(heavyByPattern.get(s.pattern) ?? []), s])
  }
  const heavySlugs = new Set<string>()
  const heavyFamilies = new Set<string>()
  for (const [pattern, slots] of [...heavyByPattern].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const days = [...new Set(slots.map((s) => s.dayOfWeek))].sort((a, b) => a - b)
    const byDay = new Map(days.map((d) => [d, baseCandidates(input.poolForDay(d), slots[0])]))
    const common = byDay.get(days[0])!.filter((ex) => days.every((d) => byDay.get(d)!.some((o) => o.slug === ex.slug)))

    let groups: Array<{ days: number[]; cands: V3Exercise[]; slotKey: string }>
    if (common.length > 0 || days.length === 1) {
      groups = [{ days, cands: common, slotKey: `heavy:${pattern}` }]
    } else {
      // Tage aufsteigend, daher sind die Gruppen nach kleinstem Tag geordnet.
      const byCandSet = new Map<string, { days: number[]; cands: V3Exercise[]; slotKey: string }>()
      for (const d of days) {
        const cands = byDay.get(d)!
        const setKey = cands.map((ex) => ex.slug).sort().join('|')
        const g = byCandSet.get(setKey)
        if (g) g.days.push(d)
        else byCandSet.set(setKey, { days: [d], cands, slotKey: `heavy:${pattern}:${d}` })
      }
      groups = [...byCandSet.values()]
      if (groups.length > 1) notes.push(`Tag ${days.join(', ')}: schwerer Slot ${pattern} je Umgebung getrennt gewählt`)
    }

    // Schnelles Neu-Generieren: vorige schwere Übung raus, wenn es ≥ 2 Kandidaten gibt (je Gruppe).
    const lastSlug = previous?.heavySlugByPattern[pattern] ?? null
    for (const group of groups) {
      const groupSlots = slots.filter((s) => group.days.includes(s.dayOfWeek))
      let cands = group.cands
      if (previous?.quick && lastSlug !== null && cands.length >= 2) cands = cands.filter((ex) => ex.slug !== lastSlug)
      const best = pickBest(
        cands,
        { ...ctxBase(groupSlots[0]), topLoadClass: topLoadClass(group.cands), heavy: true, usedInA: new Set(), lastPlanSlug: lastSlug },
        { userId: input.userId, planCount: input.planCount, slotKey: group.slotKey },
      )
      if (best === null) notes.push(`Tag ${group.days.join(', ')}: schwerer Slot ${pattern} ohne Kandidaten`)
      else {
        heavySlugs.add(best.exercise.slug)
        heavyFamilies.add(exerciseFamily(best.exercise.slug))
      }
      for (const s of groupSlots) {
        bySlotKey.set(s.key, { slot: s, exercise: best?.exercise ?? null, reason: best?.reason ?? '', candidateCount: group.cands.length })
      }
    }
  }

  // 2./3. Block A, dann Block B; je Block (Tag, Block-Reihenfolge, Index) = Eingabe-Reihenfolge.
  const familiesA = new Set<string>()
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    const usedFamilies = new Set(heavyFamilies)
    const ordered = input.slots
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.weekBlock === weekBlock && s.emphasis !== 'heavy')
      .sort((a, b) => a.s.dayOfWeek - b.s.dayOfWeek || a.i - b.i)
      .map(({ s }) => s)
    for (const slot of ordered) {
      // effectiveSlot trägt den tatsächlich genutzten Schlüssel (nach Fallback).
      const { spec: effectiveSlot, cands: base, fallbackFrom } = resolveKey(slot, input.poolForDay(slot.dayOfWeek), input, notes)
      const cands = withExclusions(base, heavySlugs, usedFamilies)
      // Schnelles Neu-Generieren (Spec 5.2a): vorige Übung an dieser Stelle raus,
      // sofern danach noch eine Kandidatin bleibt — der −40-Abzug allein reicht
      // gegen eine Klasse-1-Alternative nicht.
      const lastSlug = previous?.slugBySlotKey[slot.key] ?? null
      const withoutLast = previous?.quick && lastSlug !== null ? cands.filter((ex) => ex.slug !== lastSlug) : cands
      const best = pickBest(
        withoutLast.length > 0 ? withoutLast : cands,
        {
          ...ctxBase(slot),
          topLoadClass: topLoadClass(base),
          heavy: false,
          usedInA: weekBlock === 'B' ? familiesA : new Set(),
          lastPlanSlug: lastSlug,
        },
        { userId: input.userId, planCount: input.planCount, slotKey: slot.key },
      )
      if (best === null) {
        notes.push(`Tag ${slot.dayOfWeek}: ${slot.key} ohne Kandidaten`)
        bySlotKey.set(slot.key, { slot: effectiveSlot, exercise: null, reason: '', candidateCount: 0 })
        continue
      }
      usedFamilies.add(exerciseFamily(best.exercise.slug))
      const reason = fallbackFrom === null ? best.reason : `${best.reason} · statt ${fallbackFrom}`
      bySlotKey.set(slot.key, { slot: effectiveSlot, exercise: best.exercise, reason, candidateCount: cands.length })
    }
    if (weekBlock === 'A') {
      for (const sel of bySlotKey.values()) {
        if (sel.slot.weekBlock === 'A' && sel.exercise) familiesA.add(exerciseFamily(sel.exercise.slug))
      }
    }
  }

  return { selections: input.slots.map((s) => bySlotKey.get(s.key)!), notes }
}
