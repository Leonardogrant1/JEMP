// Generator v3: deterministische Übungsauswahl für alle Slots (Spec 5.2, 5.2a, §3.5). Pure.
// Reihenfolge: schwere Slots je Muster (gelten in A und B), dann Block A, dann Block B.
import { exerciseFamily } from '../v2/week-variation'
import { fillsSlot, withinRoleLevel } from './candidates'
import { pickBest, hasLevelFitAlternative, type ScoreContext } from './score'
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
  /** slot.key → weiches Ziel der softDimension (Plyo: Richtung), nur Bonus. */
  softTargetBySlot?: Map<string, string>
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

type Choice = { spec: Slot; base: V3Exercise[]; cands: V3Exercise[]; key: string | undefined; repeated: boolean }

/**
 * Schlüssel und Kandidatenliste eines normalen Slots. Frische Kandidaten (ohne
 * schwere Übungen des Plans, ohne Familien der Wochenvorlage) gehen vor dem
 * Schlüssel: eigener Schlüssel → fallbackOrder → ohne Schlüssel. Erst wenn
 * keiner frische hat, wird gelockert (Familien-Dedupe, dann schwere Übungen) —
 * dieselbe Übung aber nie zweimal am selben Tag. null: nichts Wählbares.
 */
function chooseCandidates(
  slot: Slot,
  pool: V3Exercise[],
  input: SelectInput,
  heavySlugs: Set<string>,
  usedFamilies: Set<string>,
  sameDaySlugs: Set<string>,
): Choice | null {
  const key = input.quotaBySlot.get(slot.key) ?? slot.quotaKey
  const specFor = (k: string | undefined): Slot => {
    const spec: Slot = { ...slot, quotaKey: k }
    if (k === undefined) delete spec.quotaKey
    return spec
  }
  const keys: Array<string | undefined> = key === undefined || !slot.dimension
    ? [key]
    : [key, ...input.fallbackOrder(slot.dimension).filter((k) => k !== key), undefined]
  const options = keys.map((k) => ({ k, spec: specFor(k), base: baseCandidates(pool, specFor(k)) }))

  for (const o of options) {
    const fresh = o.base.filter((ex) => !heavySlugs.has(ex.slug) && !usedFamilies.has(exerciseFamily(ex.slug)))
    if (fresh.length > 0) return { spec: o.spec, base: o.base, cands: fresh, key: o.k, repeated: false }
  }
  for (const o of options) {
    const notToday = o.base.filter((ex) => !sameDaySlugs.has(ex.slug))
    const noHeavy = notToday.filter((ex) => !heavySlugs.has(ex.slug))
    const cands = noHeavy.length > 0 ? noHeavy : notToday
    if (cands.length > 0) return { spec: o.spec, base: o.base, cands, key: o.k, repeated: true }
  }
  return null
}

export function selectPlan(input: SelectInput): { selections: Selection[]; notes: string[] } {
  const notes: string[] = []
  const bySlotKey = new Map<string, Selection>()
  const previous = input.previous
  const softKeyOf = (slot: Slot): string | undefined =>
    slot.softDimension ? (input.softTargetBySlot?.get(slot.key) ?? slot.softKey) : undefined
  /** Slot mit aufgelöstem weichem Ziel (für Punktwert und Selection). */
  const withSoft = (slot: Slot): Slot => {
    const softKey = softKeyOf(slot)
    return softKey === undefined ? slot : { ...slot, softKey }
  }
  const ctxBase = (slot: Slot): Omit<ScoreContext, 'topLoadClass' | 'heavy' | 'usedInA' | 'lastPlanSlug'> => ({
    quickRegen: previous?.quick ?? false,
    planeTarget: input.planeTargetBySlot.get(slot.key) ?? null,
    directionTarget: slot.softDimension === 'plyo_direction' ? (softKeyOf(slot) ?? null) : null,
  })

  // 1. Schwere Slots: einmal je Muster für den ganzen Plan, gleich in A und B.
  //    Je Tag heavy_ok-Kandidaten; ohne solche die normalen desselben Musters
  //    (Dosierung bleibt heavy). Zuerst eine Übung für alle Tage des Musters
  //    (Schnittmenge); ist die leer (z. B. Gym- und Home-Tag), wird je Gruppe
  //    von Tagen mit gleicher Kandidatenmenge gewählt.
  const heavyByPattern = new Map<string, Slot[]>()
  for (const s of input.slots) {
    if (s.emphasis !== 'heavy' || !s.pattern) continue
    heavyByPattern.set(s.pattern, [...(heavyByPattern.get(s.pattern) ?? []), s])
  }
  const heavySlugs = new Set<string>()
  const heavyFamilies = new Set<string>()
  for (const [pattern, slots] of [...heavyByPattern].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const days = [...new Set(slots.map((s) => s.dayOfWeek))].sort((a, b) => a - b)
    const byDay = new Map(days.map((d) => {
      const pool = input.poolForDay(d)
      const heavy = baseCandidates(pool, slots[0])
      if (heavy.length > 0) return [d, { cands: heavy, normal: false }] as const
      const normal = baseCandidates(pool, { ...slots[0], emphasis: 'normal' }).filter((ex) => !ex.light_only)
      return [d, { cands: normal, normal: normal.length > 0 }] as const
    }))
    const first = byDay.get(days[0])!
    const common = days.every((d) => byDay.get(d)!.normal === first.normal)
      ? first.cands.filter((ex) => days.every((d) => byDay.get(d)!.cands.some((o) => o.slug === ex.slug)))
      : []

    type Group = { days: number[]; cands: V3Exercise[]; normal: boolean; slotKey: string }
    let groups: Group[]
    if (common.length > 0 || days.length === 1) {
      groups = [{ days, cands: common, normal: first.normal, slotKey: `heavy:${pattern}` }]
    } else {
      // Tage aufsteigend, daher sind die Gruppen nach kleinstem Tag geordnet.
      const bySet = new Map<string, Group>()
      for (const d of days) {
        const { cands, normal } = byDay.get(d)!
        const setKey = `${normal}|${cands.map((ex) => ex.slug).sort().join('|')}`
        const g = bySet.get(setKey)
        if (g) g.days.push(d)
        else bySet.set(setKey, { days: [d], cands, normal, slotKey: `heavy:${pattern}:${d}` })
      }
      groups = [...bySet.values()]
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
        { ...ctxBase(groupSlots[0]), topLoadClass: topLoadClass(group.cands), hasLevelFitAlternative: hasLevelFitAlternative(group.cands), heavy: true, usedInA: new Set(), lastPlanSlug: lastSlug },
        { userId: input.userId, planCount: input.planCount, slotKey: group.slotKey },
      )
      if (best === null) {
        for (const d of group.days) notes.push(`Tag ${d}: ${pattern} ohne Kandidaten → gestrichen`)
      } else {
        if (group.normal) for (const d of group.days) notes.push(`Tag ${d}: schwerer Slot ${pattern} ohne heavy_ok → normale Übung`)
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
    // Übungen je Tag (inkl. schwerer), damit eine Lockerung nie am selben Tag wiederholt.
    const sameDay = new Map<number, Set<string>>()
    const todayOf = (dow: number) => sameDay.get(dow) ?? sameDay.set(dow, new Set()).get(dow)!
    for (const sel of bySlotKey.values()) {
      if (sel.slot.weekBlock === weekBlock && sel.exercise) todayOf(sel.slot.dayOfWeek).add(sel.exercise.slug)
    }
    const ordered = input.slots
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.weekBlock === weekBlock && s.emphasis !== 'heavy')
      .sort((a, b) => a.s.dayOfWeek - b.s.dayOfWeek || a.i - b.i)
      .map(({ s }) => s)
    for (const slot of ordered) {
      const today = todayOf(slot.dayOfWeek)
      const choice = chooseCandidates(slot, input.poolForDay(slot.dayOfWeek), input, heavySlugs, usedFamilies, today)
      if (choice === null) {
        notes.push(slot.role === 'kraft' && slot.pattern
          ? `Tag ${slot.dayOfWeek}: ${slot.pattern} ohne Kandidaten → gestrichen`
          : `Tag ${slot.dayOfWeek}: ${slot.key} ohne Kandidaten`)
        const ownKey = input.quotaBySlot.get(slot.key) ?? slot.quotaKey
        bySlotKey.set(slot.key, { slot: withSoft(ownKey === undefined ? slot : { ...slot, quotaKey: ownKey }), exercise: null, reason: '', candidateCount: 0 })
        continue
      }
      const ownKey = input.quotaBySlot.get(slot.key) ?? slot.quotaKey
      const fellBack = choice.key !== ownKey
      if (fellBack) notes.push(`Tag ${slot.dayOfWeek}: ${slot.dimension} ${ownKey} ohne Kandidaten → ${choice.key ?? 'ohne Schlüssel'}`)
      // Schnelles Neu-Generieren (Spec 5.2a): vorige Übung an dieser Stelle raus,
      // sofern danach noch eine Kandidatin bleibt — der −40-Abzug allein reicht
      // gegen eine Klasse-1-Alternative nicht.
      const lastSlug = previous?.slugBySlotKey[slot.key] ?? null
      const withoutLast = previous?.quick && lastSlug !== null ? choice.cands.filter((ex) => ex.slug !== lastSlug) : choice.cands
      const best = pickBest(
        withoutLast.length > 0 ? withoutLast : choice.cands,
        {
          ...ctxBase(slot),
          // Lastklassen-Neutralität hängt am tatsächlich benutzten Schlüssel (auch nach Rückfall).
          ...(slot.dimension === 'power_type' ? { powerType: choice.key ?? null } : {}),
          topLoadClass: topLoadClass(choice.base),
          ...(slot.role === 'kraft' ? { hasLevelFitAlternative: hasLevelFitAlternative(choice.base) } : {}),
          heavy: false,
          usedInA: weekBlock === 'B' ? familiesA : new Set(),
          lastPlanSlug: lastSlug,
        },
        { userId: input.userId, planCount: input.planCount, slotKey: slot.key },
      )!
      if (choice.repeated) notes.push(`Tag ${slot.dayOfWeek}: ${slot.blockType} Pool erschöpft → ${best.exercise.slug} wiederholt`)
      usedFamilies.add(exerciseFamily(best.exercise.slug))
      today.add(best.exercise.slug)
      const reason = fellBack ? `${best.reason} · statt ${ownKey}` : best.reason
      bySlotKey.set(slot.key, { slot: withSoft(choice.spec), exercise: best.exercise, reason, candidateCount: choice.cands.length })
    }
    if (weekBlock === 'A') {
      for (const sel of bySlotKey.values()) {
        if (sel.slot.weekBlock === 'A' && sel.exercise) familiesA.add(exerciseFamily(sel.exercise.slug))
      }
    }
  }

  return { selections: input.slots.map((s) => bySlotKey.get(s.key)!), notes }
}
