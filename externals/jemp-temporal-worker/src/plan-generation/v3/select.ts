// Generator v3: deterministische Übungsauswahl für alle Slots (Spec 5.2, 5.2a, §3.5). Pure.
// Reihenfolge: schwere Slots je Muster (gelten in A und B), dann Block A, dann Block B.
import { exerciseFamily } from '../v2/week-variation'
import { dayFamily } from './family'
import { fillsSlot, isFootwork, isOverheadPress, lateralityPreferred, withinRoleLevel } from './candidates'
import { pickBest, hasLevelFitAlternative, scoredLoadClass, type ScoreContext } from './score'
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
  /** Fußarbeit (Leiter) im Plyo-Block erlaubt: Sport mit quick_feet-Gewicht 3 und
   *  Leiter-Gewicht > 0. Dann höchstens einmal je Wochen-Block und nur, wenn der Block
   *  noch einen weiteren quick_feet-Slot für einen reaktiven Hop hat (18.12.). */
  footworkInPlyo?: boolean
}

/** Kandidaten ohne Ausschlüsse: Rolle/Schlüssel, Tages-Pool, Level je Rolle.
 *  Mini-Plyo (Würfe): Medizinball zuerst, Kabel/Landmine nur ohne Medizinball (18.12.). */
/** Vorzug mit Rückfall: die bevorzugten, wenn es welche gibt, sonst alle. */
const preferOr = (cands: V3Exercise[], preferred: V3Exercise[]) => (preferred.length > 0 ? preferred : cands)

function baseCandidates(pool: V3Exercise[], spec: SlotSpec): V3Exercise[] {
  let cands = pool.filter((ex) => fillsSlot(ex, spec) && withinRoleLevel(ex, spec.role, ex.user_level))
  if (spec.overhead) cands = preferOr(cands, cands.filter(isOverheadPress))
  if (spec.laterality) cands = preferOr(cands, lateralityPreferred(cands, spec))
  // Plyo-Richtung (18.12.): Vorzug mit Rückfall. Im Unterkörper-Block Rotation nur
  // auf dem Schwung-Platz — ein Drehsprung ist Notlösung, nie Ziel.
  if (spec.softDimension === 'plyo_direction' && spec.softKey
    && !(spec.softKey === 'rotational' && spec.plyoVariant === 'lower' && spec.quotaKey !== 'swing')) {
    cands = preferOr(cands, cands.filter((ex) => ex.plyo_direction === spec.softKey))
  }
  if (spec.mini !== 'rotation' && spec.mini !== 'upper') return cands
  return preferOr(cands, cands.filter((ex) => ex.medicine_ball))
}

const topLoadClass = (cands: V3Exercise[], heavy = false): 1 | 2 | 3 =>
  cands.reduce<1 | 2 | 3>((top, ex) => Math.max(top, scoredLoadClass(ex, heavy)) as 1 | 2 | 3, 1)

type Choice = { spec: Slot; base: V3Exercise[]; cands: V3Exercise[]; key: string | undefined; repeated: boolean }

/**
 * Schlüssel und Kandidatenliste eines normalen Slots. Frische Kandidaten (ohne
 * schwere Übungen des Plans, ohne Familien der Wochenvorlage) gehen vor dem
 * Schlüssel: eigener Schlüssel → fallbackOrder → ohne Schlüssel. Erst wenn
 * keiner frische hat, wird gelockert (Familien-Dedupe, dann schwere Übungen) —
 * dieselbe Übung aber nie zweimal am selben Tag, und (18.12.) höchstens eine
 * Übung je Familie und Tag (dayFamily). null: nichts Wählbares.
 */
function chooseCandidates(
  slot: Slot,
  pool: V3Exercise[],
  input: SelectInput,
  heavySlugs: Set<string>,
  usedFamilies: Set<string>,
  sameDaySlugs: Set<string>,
  /** Schon gewählte Übungen der Woche — Ergänzungen aus dem Auffüllen nie doppelt. */
  weekSlugs: Set<string> = new Set(),
  /** Familien des Tages (dayFamily) — hart, wird nie gelockert. */
  sameDayFamilies: Set<string> = new Set(),
): Choice | null {
  const key = input.quotaBySlot.get(slot.key) ?? slot.quotaKey
  const specFor = (k: string | undefined): Slot => {
    const spec: Slot = { ...slot, quotaKey: k }
    if (k === undefined) delete spec.quotaKey
    return spec
  }
  // Sprung-Platz (max_jump/quick_feet) weicht erst auf die andere Sprung-Art aus, Schwung zuletzt (18.12.).
  const fallback = !slot.dimension ? [] : input.fallbackOrder(slot.dimension).filter((k) => k !== key)
  const jumpFirst = slot.dimension === 'power_type' && key !== 'swing'
    ? [...fallback.filter((k) => k !== 'swing'), ...fallback.filter((k) => k === 'swing')]
    : fallback
  const keys: Array<string | undefined> = key === undefined || !slot.dimension ? [key] : [key, ...jumpFirst, undefined]
  let options = keys.map((k) => ({ k, spec: specFor(k), base: baseCandidates(pool, specFor(k)) }))
  // Oberkörper-Plyo und Mini-Plyo (18.12.): ein Rotations-Ziel geht vor der
  // Power-Art — erst jede Art rotierend, dann wie gehabt.
  if (slot.softDimension === 'plyo_direction' && slot.plyoVariant !== 'lower' && slot.softKey === 'rotational') {
    options = [...options.map((o) => ({ ...o, base: o.base.filter((ex) => ex.plyo_direction === 'rotational') })), ...options]
  }

  options = options.map((o) => ({ ...o, base: o.base.filter((ex) => !sameDayFamilies.has(dayFamily(ex))) }))
  const freshOf = (base: V3Exercise[]) => base.filter((ex) => !heavySlugs.has(ex.slug) && !usedFamilies.has(exerciseFamily(ex.slug)))
  for (const o of options) {
    const fresh = freshOf(o.base)
    if (fresh.length > 0) return { spec: o.spec, base: o.base, cands: fresh, key: o.k, repeated: false }
  }
  // Ein- oder beidbeinig ist ein Vorzug, kein Muss (20.12.): ohne frische Übung der
  // Wunsch-Seite lieber eine frische der anderen als eine Wiederholung — ohne Gewichte
  // gab es beidbeinig je Muster nur eine Übung (Banded RDL, Spanish Squat 3× die Woche).
  if (slot.laterality) {
    for (const o of options) {
      const spec = { ...o.spec }
      delete spec.laterality
      const base = baseCandidates(pool, spec).filter((ex) => !sameDayFamilies.has(dayFamily(ex)))
      const fresh = freshOf(base)
      if (fresh.length > 0) return { spec, base, cands: fresh, key: o.k, repeated: false }
    }
  }
  for (const o of options) {
    // Ergänzungen aus dem Auffüllen nie mit einer Übung, die in der Woche schon steht — dann fällt der Platz weg.
    const notToday = o.base.filter((ex) => !sameDaySlugs.has(ex.slug) && !(slot.extra && weekSlugs.has(ex.slug)))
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

  // 0. Schwerer Slot ohne schwer geeignete Übung (heavy_ok) am Tag: wird ein
  //    normaler Slot desselben Musters — normale Auswahl und normale Dosierung
  //    statt 3–5 Wdh. mit einer Übung, die dafür nicht taugt (18.12.).
  //    Ganz ohne Kandidaten bleibt er schwer und wird unten gestrichen.
  const demoted = new Set<string>()
  const slots = input.slots.map((s) => {
    if (s.emphasis !== 'heavy' || !s.pattern) return s
    const pool = input.poolForDay(s.dayOfWeek)
    if (baseCandidates(pool, s).length > 0) return s
    if (!baseCandidates(pool, { ...s, emphasis: 'normal' }).some((ex) => !ex.light_only)) return s
    const note = `Tag ${s.dayOfWeek}: schwerer Slot ${s.pattern} ohne heavy_ok → normaler Slot`
    if (!demoted.has(note)) notes.push(note)
    demoted.add(note)
    return { ...s, emphasis: 'normal' as const }
  })

  // 1. Schwere Slots: einmal je Muster für den ganzen Plan, gleich in A und B.
  //    Zuerst eine Übung für alle Tage des Musters (Schnittmenge); ist die leer
  //    (z. B. Gym- und Home-Tag), wird je Gruppe von Tagen mit gleicher
  //    Kandidatenmenge gewählt.
  const heavyByPattern = new Map<string, Slot[]>()
  for (const s of slots) {
    if (s.emphasis !== 'heavy' || !s.pattern) continue
    heavyByPattern.set(s.pattern, [...(heavyByPattern.get(s.pattern) ?? []), s])
  }
  const heavySlugs = new Set<string>()
  const heavyFamilies = new Set<string>()
  // Familien der schweren Übungen je Tag (18.12.): zwei schwere Muster am selben
  // Tag nicht aus einer Familie (Trap Bar + RDL = deadlift), sofern möglich.
  const heavyFamByDay = new Map<number, Set<string>>()
  for (const [pattern, patternSlots] of [...heavyByPattern].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const days = [...new Set(patternSlots.map((s) => s.dayOfWeek))].sort((a, b) => a - b)
    const byDay = new Map(days.map((d) => [d, baseCandidates(input.poolForDay(d), patternSlots[0])] as const))
    const first = byDay.get(days[0])!
    const common = first.filter((ex) => days.every((d) => byDay.get(d)!.some((o) => o.slug === ex.slug)))

    type Group = { days: number[]; cands: V3Exercise[]; slotKey: string }
    let groups: Group[]
    if (common.length > 0 || days.length === 1) {
      groups = [{ days, cands: common, slotKey: `heavy:${pattern}` }]
    } else {
      // Tage aufsteigend, daher sind die Gruppen nach kleinstem Tag geordnet.
      const bySet = new Map<string, Group>()
      for (const d of days) {
        const cands = byDay.get(d)!
        const setKey = cands.map((ex) => ex.slug).sort().join('|')
        const g = bySet.get(setKey)
        if (g) g.days.push(d)
        else bySet.set(setKey, { days: [d], cands, slotKey: `heavy:${pattern}:${d}` })
      }
      groups = [...bySet.values()]
      if (groups.length > 1) notes.push(`Tag ${days.join(', ')}: schwerer Slot ${pattern} je Umgebung getrennt gewählt`)
    }

    // Schnelles Neu-Generieren: vorige schwere Übung raus, wenn es ≥ 2 Kandidaten gibt (je Gruppe).
    const lastSlug = previous?.heavySlugByPattern[pattern] ?? null
    for (const group of groups) {
      const groupSlots = patternSlots.filter((s) => group.days.includes(s.dayOfWeek))
      const clash = (ex: V3Exercise) => group.days.some((d) => heavyFamByDay.get(d)?.has(dayFamily(ex)))
      let cands = preferOr(group.cands, group.cands.filter((ex) => !clash(ex)))
      if (previous?.quick && lastSlug !== null && cands.length >= 2) cands = cands.filter((ex) => ex.slug !== lastSlug)
      const best = pickBest(
        cands,
        { ...ctxBase(groupSlots[0]), topLoadClass: topLoadClass(group.cands, true), hasLevelFitAlternative: hasLevelFitAlternative(group.cands), heavy: true, usedInA: new Set(), lastPlanSlug: lastSlug },
        { userId: input.userId, planCount: input.planCount, slotKey: group.slotKey },
      )
      if (best === null) {
        for (const d of group.days) notes.push(`Tag ${d}: ${pattern} ohne Kandidaten → gestrichen`)
      } else {
        heavySlugs.add(best.exercise.slug)
        heavyFamilies.add(exerciseFamily(best.exercise.slug))
        for (const d of group.days) (heavyFamByDay.get(d) ?? heavyFamByDay.set(d, new Set()).get(d)!).add(dayFamily(best.exercise))
      }
      for (const s of groupSlots) {
        bySlotKey.set(s.key, { slot: s, exercise: best?.exercise ?? null, reason: best?.reason ?? '', candidateCount: group.cands.length })
      }
    }
  }

  // 2./3. Block A, dann Block B; je Block (Tag, Block-Reihenfolge, Index) = Eingabe-Reihenfolge.
  // Mini-Plyo (23.12.) erst nach allen übrigen Plätzen beider Blöcke: es kommt nur
  // dazu und nimmt den Plyo-Blöcken keine Übung, Familie oder A/B-Abwechslung weg.
  const familiesA = new Set<string>()
  type BlockState = { usedFamilies: Set<string>; sameDay: Map<number, Set<string>>; sameDayFam: Map<number, Set<string>>; footworkUsed: boolean }
  const stateBy = new Map<WeekBlock, BlockState>()
  const phases: Array<[WeekBlock, boolean]> = [['A', false], ['B', false], ['A', true], ['B', true]]
  for (const [weekBlock, miniPhase] of phases) {
    const state = stateBy.get(weekBlock) ?? stateBy.set(weekBlock, { usedFamilies: new Set(heavyFamilies), sameDay: new Map(), sameDayFam: new Map(), footworkUsed: false }).get(weekBlock)!
    const usedFamilies = state.usedFamilies
    // Übungen je Tag (inkl. schwerer), damit eine Lockerung nie am selben Tag wiederholt.
    const sameDay = state.sameDay
    const todayOf = (dow: number) => sameDay.get(dow) ?? sameDay.set(dow, new Set()).get(dow)!
    // Familien je Tag (18.12.): höchstens eine Übung je Familie, über alle Blöcke.
    const sameDayFam = state.sameDayFam
    const familiesOf = (dow: number) => sameDayFam.get(dow) ?? sameDayFam.set(dow, new Set()).get(dow)!
    if (!miniPhase) for (const sel of bySlotKey.values()) {
      if (sel.slot.weekBlock !== weekBlock || !sel.exercise) continue
      todayOf(sel.slot.dayOfWeek).add(sel.exercise.slug)
      familiesOf(sel.slot.dayOfWeek).add(dayFamily(sel.exercise))
    }
    // Fußarbeit ergänzt die reaktiven Hops, ersetzt sie nicht: einmal je Block, und
    // nur wenn mindestens ein weiterer quick_feet-Slot für einen Hop bleibt.
    const quickFeetSlots = slots.filter((s) => s.weekBlock === weekBlock && input.quotaBySlot.get(s.key) === 'quick_feet').length
    const footworkOk = (slot: Slot) => input.footworkInPlyo === true && slot.role === 'plyo' && !state.footworkUsed
      && input.quotaBySlot.get(slot.key) === 'quick_feet' && quickFeetSlots >= 2
    const ordered = slots
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.weekBlock === weekBlock && s.emphasis !== 'heavy' && Boolean(s.mini) === miniPhase)
      .sort((a, b) => a.s.dayOfWeek - b.s.dayOfWeek || a.i - b.i)
      .map(({ s }) => s)
    for (const slot of ordered) {
      const today = todayOf(slot.dayOfWeek)
      const pool = input.poolForDay(slot.dayOfWeek).filter((ex) => !isFootwork(ex) || footworkOk(slot))
      const weekSlugs = new Set([...sameDay.values()].flatMap((s) => [...s]))
      const choice = chooseCandidates(withSoft(slot), pool, input, heavySlugs, usedFamilies, today, weekSlugs, familiesOf(slot.dayOfWeek))
      if (choice === null) {
        // Nur die Familienregel blockiert (alle Power-Arten/Richtungen probiert):
        // Platz bewusst weglassen, die Zeit gibt das Auffüllen an andere Blöcke.
        const familyOnly = chooseCandidates(withSoft(slot), pool, input, heavySlugs, usedFamilies, today, weekSlugs) !== null
        notes.push(familyOnly
          ? `Tag ${slot.dayOfWeek}: ${slot.key} weggelassen — Familie schon am Tag`
          : slot.role === 'kraft' && slot.pattern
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
      familiesOf(slot.dayOfWeek).add(dayFamily(best.exercise))
      if (isFootwork(best.exercise)) state.footworkUsed = true
      const reason = fellBack ? `${best.reason} · statt ${ownKey}` : best.reason
      bySlotKey.set(slot.key, { slot: withSoft(choice.spec), exercise: best.exercise, reason, candidateCount: choice.cands.length })
    }
    if (weekBlock === 'A') {
      for (const sel of bySlotKey.values()) {
        if (sel.slot.weekBlock === 'A' && sel.exercise) familiesA.add(exerciseFamily(sel.exercise.slug))
      }
    }
  }

  return { selections: slots.map((s) => bySlotKey.get(s.key)!), notes }
}
