import { describe, it, expect } from 'vitest'
import type { PlacedDay, PlannedWorkoutBlock, WeekLayout } from '../../week-layout'
import {
  applyStep, exerciseCountRange, fillDay, trimOrder, fillWeights, isDayBeforeGame, isUpperDay, ladderWarmupDays, miniPlyoKinds,
  nextFillKind, nextQuotaKey, emptyDayFill, type DayFill, type DayFillContext, type FillEnv,
} from '../fill'
import { blocksForWeekBlock, buildSlots } from '../slots'

const day = (dow: number, minutes = 90): PlacedDay => ({
  day_of_week: dow, session_type: 'training', minutes, dose: 'normal',
  carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false, suppress_micro_dose: false,
})
const blk = (block_type: string, over: Partial<PlannedWorkoutBlock> = {}): PlannedWorkoutBlock =>
  ({ block_type, variant: null, emphasis: 'normal', ...over } as PlannedWorkoutBlock)

/** Mo: Plyo + Unterkörper schwer + Core; Mi: nur Oberkörper. */
const layout: WeekLayout = {
  placement: { days: [day(1), day(3)], carrier: 'integrated', notes: [] },
  workouts: [
    { day_of_week: 1, dropped: [], estimated_minutes: 60, blocks: [
      blk('warmup'), blk('plyo', { variant: 'lower' }),
      blk('lower_strength', { emphasis: 'heavy', patterns: [{ pattern: 'knee_dominant', emphasis: 'heavy' }] }),
      blk('core'), blk('cooldown'),
    ] },
    { day_of_week: 3, dropped: [], estimated_minutes: 60, blocks: [
      blk('warmup'), blk('upper_strength', { emphasis: 'heavy', patterns: [{ pattern: 'push_vertical', emphasis: 'heavy' }] }), blk('cooldown'),
    ] },
  ],
  carrier: 'integrated', notes: [],
} as unknown as WeekLayout

const env = (cap = 3): FillEnv => {
  const baseSlots = buildSlots(layout)
  return { layout, baseSlots, quotaBySlot: new Map(), lookup: () => 1, plyoCap: () => cap }
}
const ctx = (over: Partial<DayFillContext> = {}): DayFillContext => ({
  beginner: false, dayBeforeGame: false, reduced: false, carriesFinisher: false,
  pillar: { plyo: 3, strength: 2, mobility: 1, conditioning: 1 }, ...over,
})
/** Fake-Schätzung: Basis + feste Minuten je Ergänzung. */
const estimateOf = (base: number) => (f: DayFill) =>
  base + f.extraSlots.length * 5 + f.setBonus * 4 + f.extraCooldown * 2 + (f.finisher ? 10 : 0)

describe('fillWeights', () => {
  it('Tag vor dem Spiel: nur Mobility und Core', () => {
    expect(fillWeights(ctx({ dayBeforeGame: true }))).toEqual({ mobility: 1, core: 1 })
  })
  it('Einsteiger: Technik → Mobility → Prophylaxe → Core, keine Kraft-Sätze', () => {
    const w = fillWeights(ctx({ beginner: true }))
    expect(w.kraft).toBeUndefined()
    expect(w.technik! > w.mobility! && w.mobility! > w.accessory! && w.accessory! > w.core!).toBe(true)
    expect(w.plyo).toBeLessThan(w.core!)
  })
  it('Kondition erst ab Säule 2 und nur ohne eigenen Finisher; Accessory fest 1', () => {
    expect(fillWeights(ctx()).kondition).toBe(0)
    expect(fillWeights(ctx({ pillar: { plyo: 0, strength: 1, mobility: 1, conditioning: 2 } })).kondition).toBe(2)
    expect(fillWeights(ctx({ carriesFinisher: true, pillar: { plyo: 0, strength: 1, mobility: 1, conditioning: 3 } })).kondition).toBe(0)
    expect(fillWeights(ctx({ pillar: { plyo: 3, strength: 3, mobility: 3, conditioning: 3 } })).accessory).toBe(1)
  })
})

describe('nextFillKind', () => {
  it('reihum nach Gewicht ÷ (1 + ergänzt)', () => {
    const weights = { plyo: 3, kraft: 2, core: 1 }
    const added: Record<string, number> = {}
    const seq: string[] = []
    for (let i = 0; i < 6; i++) {
      const k = nextFillKind(weights, added, new Set())!
      seq.push(k)
      added[k] = (added[k] ?? 0) + 1
    }
    expect(seq).toEqual(['plyo', 'kraft', 'plyo', 'plyo', 'kraft', 'core'])
    expect(nextFillKind(weights, {}, new Set(['plyo', 'kraft', 'core']))).toBeNull()
  })
})

describe('nextQuotaKey', () => {
  it('höchster offener Anteil, Ausschluss, Gewicht 0 nie', () => {
    expect(nextQuotaKey({ swing: 1, max_jump: 2, quick_feet: 3 }, {})).toBe('quick_feet')
    expect(nextQuotaKey({ swing: 1, max_jump: 2, quick_feet: 3 }, { quick_feet: 2 })).toBe('max_jump')
    expect(nextQuotaKey({ swing: 3, max_jump: 0 }, {}, new Set(['swing']))).toBeUndefined()
  })
})

describe('Kalender, Leiter, Mini-Plyo', () => {
  it('Tag vor dem Spiel, auch Sonntag → Montag', () => {
    expect(isDayBeforeGame(5, [6])).toBe(true)
    expect(isDayBeforeGame(7, [1])).toBe(true)
    expect(isDayBeforeGame(4, [6])).toBe(false)
  })
  it('Leiter höchstens 2× je Woche, Plyo-Tage zuerst, nie reine Oberkörper-Tage', () => {
    const days = [
      { dow: 1, lowerPlyo: false, lowerStrength: true },
      { dow: 2, lowerPlyo: false, lowerStrength: false },
      { dow: 4, lowerPlyo: true, lowerStrength: false },
      { dow: 5, lowerPlyo: true, lowerStrength: true },
    ]
    expect(ladderWarmupDays(days)).toEqual(new Set([4, 5]))
    expect(ladderWarmupDays(days.filter((d) => !d.lowerPlyo))).toEqual(new Set([1]))
  })
  it('Mini-Plyo aus den Gewichten (mini_plyo): Gewicht > 0, absteigend, Gleichstand Rotation → Oberkörper → Füße', () => {
    const weights = (w: Record<string, number>) => (_d: string, k: string) => w[k] ?? 0
    expect(miniPlyoKinds(weights({ rotation: 1, quick_feet_low: 1 }))).toEqual(['rotation', 'quick_feet_low'])
    expect(miniPlyoKinds(weights({ rotation: 1, upper: 1 }))).toEqual(['rotation', 'upper'])
    expect(miniPlyoKinds(weights({ rotation: 1, upper: 2 }))).toEqual(['upper', 'rotation'])
    expect(miniPlyoKinds(weights({}))).toEqual([])
    expect(isUpperDay(blocksForWeekBlock(layout, 3, 'A'))).toBe(true)
    expect(isUpperDay(blocksForWeekBlock(layout, 1, 'A'))).toBe(false)
  })
})

describe('applyStep', () => {
  it('Plyo nur bis zur Obergrenze, höchstens ein Schwung je Tag', () => {
    const e = { ...env(3), lookup: (_d: string, k: string) => (k === 'swing' ? 3 : 1) }
    const at = { weekBlock: 'A' as const, dow: 1 }
    const one = applyStep('plyo', emptyDayFill(), at, ctx(), e, [])!
    expect(one.extraSlots[0]).toMatchObject({ role: 'plyo', blockType: 'plyo', key: 'A:1:plyo:2', quotaKey: 'swing', extra: true })
    // Basis 2 + 1 = Obergrenze 3.
    expect(applyStep('plyo', one, at, ctx(), e, [])).toBeNull()
    const capped = { ...e, plyoCap: () => 4 }
    const two = applyStep('plyo', one, at, ctx(), capped, [])!
    expect(two.extraSlots[1].quotaKey).not.toBe('swing')
  })
  it('Mini-Plyo zählt nicht gegen die Plyo-Richtungen des Blocks (23.12.)', () => {
    const e = env(4)
    const at = { weekBlock: 'A' as const, dow: 1 }
    const alone = applyStep('plyo', emptyDayFill(), at, ctx(), e, [])!.extraSlots[0]
    expect(alone.softKey).toBeDefined()
    // Mini-Plyo am Oberkörper-Tag mit derselben Richtung, mehrfach: der Block-Platz bleibt gleich.
    const mini = (i: number) => ({ role: 'plyo' as const, blockType: 'plyo', key: `A:3:plyo:${i}`, weekBlock: 'A' as const, dayOfWeek: 3, index: i,
      plyoVariant: 'lower' as const, mini: 'quick_feet_low' as const, softDimension: 'plyo_direction' as const, softKey: alone.softKey, extra: true })
    const withMini = applyStep('plyo', emptyDayFill(), at, ctx(), e, [mini(0), mini(1), mini(2)])!.extraSlots[0]
    expect(withMini.softKey).toBe(alone.softKey)
  })
  it('Kraft: erst +1 Satz, dann leichte Ergänzung; reduziert/Einsteiger ohne Sätze', () => {
    const at = { weekBlock: 'A' as const, dow: 1 }
    const set = applyStep('kraft', emptyDayFill(), at, ctx(), env(), [])!
    expect(set.setBonus).toBe(1)
    const light = applyStep('kraft', set, at, ctx(), env(), [])!
    // Woche hat nur Knie → die leichte Ergänzung nimmt das seltenere Muster (18.12.).
    expect(light.extraSlots[0]).toMatchObject({ role: 'kraft', pattern: 'hinge', emphasis: 'light' })
    expect(applyStep('kraft', light, at, ctx(), env(), [])).toBeNull()
    expect(applyStep('kraft', emptyDayFill(), at, ctx({ reduced: true }), env(), [])!.setBonus).toBe(0)
    expect(applyStep('kraft', emptyDayFill(), at, ctx({ dayBeforeGame: true }), env(), [])!.setBonus).toBe(0)
    expect(applyStep('technik', emptyDayFill(), at, ctx({ beginner: true }), env(), [])!.setBonus).toBe(0)
  })
  it('Accessory ergänzt den fehlenden Block, höchstens 3', () => {
    const at = { weekBlock: 'A' as const, dow: 1 }
    let f = emptyDayFill()
    for (let i = 0; i < 3; i++) f = applyStep('accessory', f, at, ctx(), env(), [])!
    expect(f.addedBlocks).toEqual([{ block_type: 'accessory', variant: null }])
    expect(f.extraSlots.map((s) => s.key)).toEqual(['A:1:accessory:0', 'A:1:accessory:1', 'A:1:accessory:2'])
    expect(applyStep('accessory', f, at, ctx(), env(), [])).toBeNull()
  })
})

describe('Übungsanzahl, Sätze, Kürzen, schwächstes Muster (18.12.)', () => {
  const twoPattern = (extra: PlannedWorkoutBlock[] = []): WeekLayout => ({
    placement: { days: [day(1)], carrier: 'integrated', notes: [] },
    workouts: [{ day_of_week: 1, dropped: [], estimated_minutes: 90, blocks: [
      blk('warmup'),
      blk('lower_strength', { emphasis: 'heavy', patterns: [{ pattern: 'knee_dominant', emphasis: 'heavy' }, { pattern: 'hinge', emphasis: 'normal' }] }),
      ...extra, blk('cooldown'),
    ] }],
    carrier: 'integrated', notes: [],
  } as unknown as WeekLayout)
  const envOf = (l: WeekLayout): FillEnv => ({ layout: l, baseSlots: buildSlots(l), quotaBySlot: new Map(), lookup: () => 1, plyoCap: () => 3 })
  const at = { weekBlock: 'A' as const, dow: 1 }

  it('Zielspannen: 45 → 6–8, 60 → 8–10, 90 → 10–12, Einsteiger 6–8', () => {
    expect(exerciseCountRange(30, false)).toEqual({ min: 6, max: 8 })
    expect(exerciseCountRange(45, false)).toEqual({ min: 6, max: 8 })
    expect(exerciseCountRange(60, false)).toEqual({ min: 8, max: 10 })
    expect(exerciseCountRange(90, false)).toEqual({ min: 10, max: 12 })
    expect(exerciseCountRange(90, true)).toEqual({ min: 6, max: 8 })
  })

  it('ab der Untergrenze zuerst Sätze; nie über die Obergrenze an Übungen', () => {
    const r = fillDay({
      at, target: 90, ctx: ctx(), env: env(4), otherExtras: [], miniPlyo: [], exerciseRange: { min: 8, max: 10 },
      estimate: (f) => ({ minutes: 50 + f.extraSlots.length * 5 + f.setBonus * 4 + f.extraCooldown * 2, exercises: 9 + f.extraSlots.length }),
    })
    expect(r.steps[0]).toBe('saetze')
    expect(r.fill.setBonus).toBe(2)
    expect(r.fill.extraSlots.length).toBeLessThanOrEqual(1)
  })

  it('reduzierter Tag (Spielwoche, kompakt): keine Zusatzsätze, keine 90-%-Untergrenze — lieber kürzer', () => {
    const estimate = (base: number) => (f: DayFill) =>
      ({ minutes: 30 + f.extraSlots.length * 4 + f.setBonus * 3 + f.extraCooldown, exercises: base + f.extraSlots.filter((s) => !s.mini).length })
    const full = fillDay({ at, target: 45, ctx: ctx({ reduced: true }), env: env(4), otherExtras: [], miniPlyo: [], exerciseRange: { min: 6, max: 8 }, estimate: estimate(8) })
    expect(full.steps).toEqual([])
    expect(full.minutes).toBe(30)
    // Unter der Mindestzahl an Übungen: nur Plätze bis zur Mindestzahl, keine Sätze.
    const few = fillDay({ at, target: 45, ctx: ctx({ reduced: true }), env: env(4), otherExtras: [], miniPlyo: [], exerciseRange: { min: 6, max: 8 }, estimate: estimate(5) })
    expect(few.exercises).toBe(6)
    expect(few.fill.setBonus).toBe(0)
    // Mini-Plyo braucht Restzeit über der Untergrenze — reduziert gibt es keine.
    const upper = fillDay({ at: { weekBlock: 'A', dow: 3 }, target: 45, ctx: ctx({ reduced: true }), env: env(4), otherExtras: [], miniPlyo: ['rotation'], exerciseRange: { min: 6, max: 8 }, estimate: estimate(8) })
    expect(upper.steps).toEqual([])
  })
  it('unter der Mindestzahl an Übungen: weiter Plätze ergänzen, auch über 90 % Zeit (bis 105 %)', () => {
    const r = fillDay({
      at, target: 60, ctx: ctx(), env: env(4), otherExtras: [], miniPlyo: [], exerciseRange: { min: 8, max: 10 },
      estimate: (f) => ({ minutes: 55 + f.extraSlots.length * 2 + f.setBonus * 2 + f.extraCooldown, exercises: 6 + f.extraSlots.length }),
    })
    expect(r.exercises).toBeGreaterThanOrEqual(8)
    expect(r.minutes).toBeLessThanOrEqual(63)
  })
  it('leichter Kraftplatz: bei gleich schwachen Kombinationen das Muster mit weniger Plätzen (Ringen)', () => {
    const lower = (patterns: Array<[string, 'heavy' | 'normal']>) =>
      blk('lower_strength', { patterns: patterns.map(([pattern, emphasis]) => ({ pattern, emphasis })) })
    const l: WeekLayout = {
      placement: { days: [day(1), day(3), day(5)], carrier: 'integrated', notes: [] },
      workouts: [
        { day_of_week: 1, dropped: [], estimated_minutes: 90, blocks: [lower([['knee_dominant', 'heavy'], ['hinge', 'normal']])] },
        { day_of_week: 3, dropped: [], estimated_minutes: 90, blocks: [lower([['hinge', 'normal']])] },
        { day_of_week: 5, dropped: [], estimated_minutes: 90, blocks: [lower([['knee_dominant', 'normal'], ['hinge', 'normal']])] },
      ],
      carrier: 'integrated', notes: [],
    } as unknown as WeekLayout
    const lat: Record<string, 'bilateral' | 'unilateral'> = {
      'A:1:lower_strength:0': 'bilateral', 'A:1:lower_strength:1': 'unilateral', 'A:3:lower_strength:0': 'bilateral',
      'A:5:lower_strength:0': 'unilateral', 'A:5:lower_strength:1': 'bilateral',
    }
    const base = buildSlots(l).map((s) => (lat[s.key] ? { ...s, laterality: lat[s.key] } : s))
    const e: FillEnv = { layout: l, baseSlots: base, quotaBySlot: new Map(), lookup: () => 1, plyoCap: () => 3 }
    // Knie bi 1, uni 1 · Hinge bi 2, uni 1: Knie hat weniger Plätze → Knie, dann beidbeinig.
    const set = applyStep('kraft', emptyDayFill(), at, ctx(), e, [])!
    const light = applyStep('kraft', set, at, ctx(), e, [])!
    expect(light.extraSlots[0]).toMatchObject({ pattern: 'knee_dominant', laterality: 'bilateral' })
  })
  it('leichter Kraftplatz in Block B: Kombination, die in Block A fehlt, hat Vorrang', () => {
    const lower = (patterns: Array<[string, 'heavy' | 'normal']>) =>
      blk('lower_strength', { patterns: patterns.map(([pattern, emphasis]) => ({ pattern, emphasis })) })
    const l: WeekLayout = {
      placement: { days: [day(3, 60), day(5, 60)], carrier: 'integrated', notes: [] },
      workouts: [
        { day_of_week: 3, dropped: [], estimated_minutes: 60, blocks: [lower([['hinge', 'normal']])] },
        { day_of_week: 5, dropped: [], estimated_minutes: 60, blocks: [lower([['hinge', 'heavy'], ['knee_dominant', 'normal']])] },
      ],
      carrier: 'integrated', notes: [],
    } as unknown as WeekLayout
    // A: Hinge bi, Knie uni, Hinge bi → fehlt Knie bi und Hinge uni. B: Hinge bi, Knie bi, Hinge bi → fehlt Knie uni und Hinge uni.
    const lat: Record<string, 'bilateral' | 'unilateral'> = {
      'A:5:lower_strength:0': 'bilateral', 'A:5:lower_strength:1': 'unilateral', 'A:3:lower_strength:0': 'bilateral',
      'B:5:lower_strength:0': 'bilateral', 'B:5:lower_strength:1': 'bilateral', 'B:3:lower_strength:0': 'bilateral',
    }
    const base = buildSlots(l).map((s) => (lat[s.key] ? { ...s, laterality: lat[s.key] } : s))
    const e: FillEnv = { layout: l, baseSlots: base, quotaBySlot: new Map(), lookup: () => 1, plyoCap: () => 3 }
    const atB = { weekBlock: 'B' as const, dow: 3 }
    const set = applyStep('kraft', emptyDayFill(), atB, ctx(), e, [])!
    // Ohne Vorrang gewänne Knie einbeinig (Knie hat weniger Plätze); Hinge einbeinig fehlt aber schon in A.
    expect(applyStep('kraft', set, atB, ctx(), e, [])!.extraSlots[0]).toMatchObject({ pattern: 'hinge', laterality: 'unilateral' })
  })
  it('über 105 %: erst Kür, dann zweites Accessory, dann zweiter Core — nie Hauptübungen', () => {
    const l = twoPattern([blk('core'), blk('accessory'), blk('optional')])
    const e = envOf(l)
    const r = fillDay({
      at, target: 90, ctx: ctx(), env: e, otherExtras: [], miniPlyo: [], exerciseRange: { min: 10, max: 12 },
      estimate: (f) => ({ minutes: 102 - (f.removedSlots ?? []).length * 5, exercises: 8 - (f.removedSlots ?? []).length }),
    })
    // Nur die Kür ist streichbar: Accessory und Core haben je nur ihren ersten Platz.
    expect(r.fill.removedSlots).toEqual(['A:1:optional:0'])
    const two = { ...emptyDayFill(), extraSlots: [
      { role: 'accessory' as const, blockType: 'accessory', key: 'A:1:accessory:1', weekBlock: 'A' as const, dayOfWeek: 1, index: 1, extra: true },
      { role: 'core' as const, blockType: 'core', key: 'A:1:core:1', weekBlock: 'A' as const, dayOfWeek: 1, index: 1, extra: true },
    ] }
    expect(trimOrder(two, at, e)).toEqual(['A:1:optional:0', 'A:1:accessory:1', 'A:1:core:1'])
  })

  it('leichter Kraftplatz: schwächste Kombination Muster × Seitigkeit, bei Gleichstand nicht das schwere Muster', () => {
    const e = envOf(twoPattern())
    const set = applyStep('kraft', emptyDayFill(), at, ctx(), e, [])!
    const light = applyStep('kraft', set, at, ctx(), e, [])!
    expect(light.extraSlots[0]).toMatchObject({ pattern: 'hinge', emphasis: 'light', laterality: 'unilateral' })
  })
})

describe('fillDay', () => {
  it('füllt bis ≥ 90 %, nie über 105 %', () => {
    const r = fillDay({ at: { weekBlock: 'A', dow: 1 }, target: 90, ctx: ctx(), env: env(4), otherExtras: [], estimate: estimateOf(55), miniPlyo: [] })
    expect(r.minutes).toBeGreaterThanOrEqual(81)
    expect(r.minutes).toBeLessThanOrEqual(94)
    expect(r.steps[0]).toBe('plyo')
  })
  it('ein Schritt über 105 % wird zurückgenommen', () => {
    // 80 + Finisher (10) = 90 > 84 bei Ziel 80 → nicht.
    const r = fillDay({
      at: { weekBlock: 'A', dow: 1 }, target: 80, env: env(), otherExtras: [], miniPlyo: [],
      ctx: ctx({ pillar: { plyo: 0, strength: 0, mobility: 0, conditioning: 3 } }),
      estimate: (f) => 70 + (f.finisher ? 20 : 0) + f.extraSlots.length * 3,
    })
    expect(r.fill.finisher).toBe(false)
    expect(r.minutes).toBeLessThanOrEqual(84)
  })
  it('Einsteiger: keine Zusatzsätze, Technik zuerst', () => {
    const r = fillDay({ at: { weekBlock: 'A', dow: 1 }, target: 90, ctx: ctx({ beginner: true }), env: env(2), otherExtras: [], estimate: estimateOf(50), miniPlyo: [] })
    expect(r.fill.setBonus).toBe(0)
    expect(r.steps[0]).toBe('technik')
    expect(r.steps[1]).toBe('mobility')
  })
  it('Tag vor dem Spiel: kein Auffüllen auf 90 %; unter der Mindestzahl nur Core', () => {
    const r = fillDay({ at: { weekBlock: 'A', dow: 1 }, target: 90, ctx: ctx({ dayBeforeGame: true }), env: env(), otherExtras: [], estimate: estimateOf(50), miniPlyo: ['rotation'] })
    expect(r.steps).toEqual([])
    const few = fillDay({
      at: { weekBlock: 'A', dow: 1 }, target: 90, ctx: ctx({ dayBeforeGame: true }), env: env(), otherExtras: [], miniPlyo: [], exerciseRange: { min: 10, max: 12 },
      estimate: (f) => ({ minutes: 50 + f.extraSlots.length * 4 + f.extraCooldown * 2, exercises: 9 + f.extraSlots.length }),
    })
    expect(few.steps).toEqual(['core'])
  })
  it('Mini-Plyo nur am Oberkörper-Tag und nur mit Restzeit', () => {
    const upper = fillDay({
      at: { weekBlock: 'A', dow: 3 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation', 'upper'],
      ctx: ctx({ pillar: { plyo: 0, strength: 0, mobility: 0, conditioning: 0 } }), estimate: estimateOf(50),
    })
    // 50 → nichts zu füllen außer Accessory/Core/Kür; Mini-Plyo erst, wenn danach noch Zeit ist.
    expect(upper.minutes).toBeLessThanOrEqual(63)
    const noTime = fillDay({
      at: { weekBlock: 'A', dow: 3 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation', 'upper'],
      ctx: ctx(), estimate: () => 60,
    })
    expect(noTime.steps).toEqual([])
    const withTime = fillDay({
      at: { weekBlock: 'A', dow: 3 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation', 'upper'],
      ctx: ctx(), estimate: (f) => 55 + f.extraSlots.filter((s) => s.mini).length * 3,
    })
    expect(withTime.steps).toEqual(['mini:rotation', 'mini:upper'])
    expect(withTime.fill.addedBlocks).toEqual([{ block_type: 'plyo', variant: 'upper' }])
    const lowerDay = fillDay({
      at: { weekBlock: 'A', dow: 1 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation'],
      ctx: ctx(), estimate: (f) => 55 + f.extraSlots.filter((s) => s.mini).length * 3,
    })
    expect(lowerDay.steps.some((s) => s.startsWith('mini'))).toBe(false)
    const beginner = fillDay({
      at: { weekBlock: 'A', dow: 3 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation'],
      ctx: ctx({ beginner: true }), estimate: (f) => 55 + f.extraSlots.filter((s) => s.mini).length * 3,
    })
    expect(beginner.steps.some((s) => s.startsWith('mini'))).toBe(false)
  })
})

describe('Mini-Plyo vor Zusatzsätzen, wenn Plyo ≥ Kraft (23.12.)', () => {
  // Oberkörper-Tag (dow 3), Mindestzahl an Übungen erreicht → ohne Regel kämen zuerst Sätze.
  const run = (pillar: DayFillContext['pillar'], over: Partial<DayFillContext> = {}) => fillDay({
    at: { weekBlock: 'A', dow: 3 }, target: 60, env: env(), otherExtras: [], miniPlyo: ['rotation', 'quick_feet_low'],
    exerciseRange: { min: 8, max: 10 }, ctx: ctx({ pillar, ...over }),
    estimate: (f) => ({
      minutes: 50 + f.extraSlots.filter((s) => !s.mini).length * 5 + f.extraSlots.filter((s) => s.mini).length * 3 + f.setBonus * 7,
      exercises: 8 + f.extraSlots.length,
    }),
  })

  it('Fußball: Plyo 2 / Kraft 2 → Mini-Plyo vor Sätzen', () => {
    const r = run({ plyo: 0, miniPlyo: 2, strength: 2, mobility: 1, conditioning: 1 })
    expect(r.steps.slice(0, 2)).toEqual(['mini:rotation', 'mini:quick_feet_low'])
    expect(r.steps.indexOf('saetze') === -1 || r.steps.indexOf('saetze') > 1).toBe(true)
  })

  it('Plyo 3 / Kraft 2 → Mini-Plyo vor Sätzen', () => {
    const r = run({ plyo: 0, miniPlyo: 3, strength: 2, mobility: 1, conditioning: 1 })
    expect(r.steps[0]).toBe('mini:rotation')
  })

  it('Kraft 3 / Plyo 2 → unverändert Sätze zuerst', () => {
    const r = run({ plyo: 0, miniPlyo: 2, strength: 3, mobility: 1, conditioning: 1 })
    expect(r.steps[0]).toBe('saetze')
  })

  it('MD-1 (Tag vor dem Spiel) → kein Mini-Plyo', () => {
    const r = run({ plyo: 0, miniPlyo: 3, strength: 2, mobility: 1, conditioning: 1 }, { dayBeforeGame: true })
    expect(r.steps.some((s) => s.startsWith('mini:'))).toBe(false)
  })

  it('reduzierter Tag (MD-2/Spielwoche) → kein Mini-Plyo', () => {
    const r = run({ plyo: 0, miniPlyo: 3, strength: 2, mobility: 1, conditioning: 1 }, { reduced: true })
    expect(r.steps.some((s) => s.startsWith('mini:'))).toBe(false)
  })
})

describe('Fehlendes Unterkörper-Muster des Plans in Woche B (23.12.)', () => {
  // Layout: einziger Unterkörper-Block (Mo) nur mit knee_dominant → hinge fehlt dem Plan.
  const run = (over: { weekBlock?: 'A' | 'B'; base?: number; otherExtras?: DayFill['extraSlots']; reduced?: boolean } = {}) => fillDay({
    at: { weekBlock: over.weekBlock ?? 'B', dow: 1 }, target: 60, env: env(4), otherExtras: over.otherExtras ?? [], miniPlyo: [],
    ctx: ctx({ reduced: over.reduced ?? false }), estimate: estimateOf(over.base ?? 40),
  })

  it('Woche B: leichte Ergänzung des fehlenden Musters als erster Schritt, vor Plyo', () => {
    const r = run()
    expect(r.steps[0]).toBe('muster:hinge')
    expect(r.fill.extraSlots[0]).toMatchObject({ role: 'kraft', blockType: 'lower_strength', pattern: 'hinge', emphasis: 'light' })
    expect(r.steps).toContain('plyo')
  })

  it('Woche A: kein Muster-Schritt (A/B-Abwechslung nur im Begleitbereich)', () => {
    expect(run({ weekBlock: 'A' }).steps).not.toContain('muster:hinge')
  })

  it('Muster schon im Plan (leichte Ergänzung in Woche A) → kein Muster-Schritt', () => {
    const aLight = { key: 'A:1:lower_strength:1', weekBlock: 'A', dayOfWeek: 1, index: 1, extra: true,
      role: 'kraft', blockType: 'lower_strength', pattern: 'hinge', emphasis: 'light' } as DayFill['extraSlots'][number]
    expect(run({ otherExtras: [aLight] }).steps.some((s) => s.startsWith('muster:'))).toBe(false)
  })

  it('reduzierter Tag oder keine Zeit (über 105 %) → kein Muster-Schritt', () => {
    expect(run({ reduced: true }).steps.some((s) => s.startsWith('muster:'))).toBe(false)
    expect(run({ base: 60 }).steps.some((s) => s.startsWith('muster:'))).toBe(false)
  })
})
