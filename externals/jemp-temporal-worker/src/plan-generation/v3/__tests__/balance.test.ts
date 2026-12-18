import { describe, it, expect } from 'vitest'
import { withBalanceTargets } from '../balance'
import { buildSlots } from '../slots'
import { fillsSlot, lateralityPreferred } from '../candidates'
import { balanceStrengthWeek, pullRatioForWeight } from '../../v2/strength-balance'
import type { WeekLayout, PlannedWorkoutBlock, PlacedDay } from '../../week-layout'
import { ex } from './helpers'

type P = Array<[string, 'heavy' | 'normal']>
const block = (bt: 'lower_strength' | 'upper_strength', patterns: P): PlannedWorkoutBlock => ({
  block_type: bt, variant: null, emphasis: patterns.some((p) => p[1] === 'heavy') ? 'heavy' : 'normal',
  patterns: patterns.map(([pattern, emphasis]) => ({ pattern, emphasis })),
})
const placed = (dow: number, minutes: number): PlacedDay => ({
  day_of_week: dow, session_type: 'training', minutes, dose: 'normal', carries_sprint_block: false,
  carries_conditioning_finisher: false, heavy_lower: false, suppress_micro_dose: false,
})
const mkLayout = (days: Array<{ dow: number; minutes: number; blocks: PlannedWorkoutBlock[] }>): WeekLayout => ({
  placement: { days: days.map((d) => placed(d.dow, d.minutes)), carrier: 'none', notes: [] },
  workouts: days.map((d) => ({ day_of_week: d.dow, blocks: d.blocks, dropped: [], estimated_minutes: d.minutes })),
  carrier: 'none', notes: [],
}) as unknown as WeekLayout

const patternsOf = (plan: Map<number, PlannedWorkoutBlock[]>, bt: string) =>
  [...plan.entries()].sort(([a], [b]) => a - b).flatMap(([, bs]) => bs.filter((b) => b.block_type === bt).flatMap((b) => b.patterns!.map((p) => p.pattern)))
const count = (xs: string[], prefix: string) => xs.filter((x) => x.startsWith(prefix)).length

describe('balanceStrengthWeek', () => {
  it('Knie/Hinge innerhalb der Woche: normale Ein-Muster-Blöcke tauschen', () => {
    const plan = new Map([
      [1, [block('lower_strength', [['hinge', 'heavy'], ['knee_dominant', 'normal']])]],
      [3, [block('lower_strength', [['hinge', 'normal']])]],
      [5, [block('lower_strength', [['hinge', 'normal']])]],
    ])
    const lower = patternsOf(balanceStrengthWeek([placed(1, 60), placed(3, 60), placed(5, 60)], plan, pullRatioForWeight(1)), 'lower_strength')
    expect(Math.abs(count(lower, 'hinge') - count(lower, 'knee'))).toBeLessThanOrEqual(1)
    // Eingabe unverändert.
    expect(plan.get(3)![0].patterns![0].pattern).toBe('hinge')
  })
  it('Ebenen per Wochen-Zähler: kompakter Zieh-Block verschiebt die Ebene nicht', () => {
    const plan = new Map([
      [1, [block('upper_strength', [['pull_horizontal', 'normal']])]],
      [3, [block('upper_strength', [['push_vertical', 'heavy'], ['pull_horizontal', 'normal']])]],
    ])
    const upper = patternsOf(balanceStrengthWeek([placed(1, 30), placed(3, 30)], plan, pullRatioForWeight(1)), 'upper_strength')
    expect(upper).toEqual(['pull_horizontal', 'push_vertical', 'pull_vertical'])
  })
  it('ab 60 min alle vier Muster, auch mit nur einem Oberkörper-Block', () => {
    const plan = new Map([[1, [block('upper_strength', [['push_vertical', 'heavy'], ['pull_horizontal', 'normal']])]]])
    const upper = patternsOf(balanceStrengthWeek([placed(1, 60)], plan, pullRatioForWeight(1)), 'upper_strength')
    expect(new Set(upper)).toEqual(new Set(['push_vertical', 'push_horizontal', 'pull_horizontal', 'pull_vertical']))
  })
  it('bei 45 min keine zusätzlichen Muster', () => {
    const plan = new Map([[1, [block('upper_strength', [['push_vertical', 'heavy'], ['pull_horizontal', 'normal']])]]])
    expect(patternsOf(balanceStrengthWeek([placed(1, 45)], plan, pullRatioForWeight(1)), 'upper_strength')).toHaveLength(2)
  })
  it('Gewicht strength_balance/pull: 1 = mind. 1 : 1 (Ziel 1,2), 2 = 1 : 1,5–2', () => {
    expect(pullRatioForWeight(1)).toEqual({ min: 1, target: 1.2, max: Infinity })
    expect(pullRatioForWeight(2)).toEqual({ min: 1.5, target: 2, max: 2 })
    expect(pullRatioForWeight(3)).toEqual({ min: 1.5, target: 2, max: 2 })
    expect(pullRatioForWeight(0)).toEqual({ min: 1, target: 1.2, max: Infinity })
  })
  it('Gewicht 2 (Klettern, Schwimmen): Ziehen mind. 1,5× Drücken, höchstens 2×', () => {
    const plan = new Map([
      [1, [block('upper_strength', [['push_vertical', 'heavy'], ['pull_horizontal', 'normal']])]],
      [3, [block('upper_strength', [['push_horizontal', 'normal'], ['pull_vertical', 'normal']])]],
    ])
    const upper = patternsOf(balanceStrengthWeek([placed(1, 60), placed(3, 60)], plan, pullRatioForWeight(2)), 'upper_strength')
    const ratio = count(upper, 'pull') / count(upper, 'push')
    expect(ratio).toBeGreaterThanOrEqual(1.5)
    expect(ratio).toBeLessThanOrEqual(2)
    expect(patternsOf(balanceStrengthWeek([placed(1, 60), placed(3, 60)], plan, pullRatioForWeight(1)), 'upper_strength')).toHaveLength(4)
  })
})

describe('withBalanceTargets', () => {
  const lead = (heavy: string, other: string) => block('lower_strength', [[heavy, 'heavy'], [other, 'normal']])
  const targets = (layout: WeekLayout, overhead = false, weekBlock: 'A' | 'B' = 'A') =>
    withBalanceTargets(buildSlots(layout), layout, { overhead }).filter((s) => s.weekBlock === weekBlock && s.role === 'kraft')
  const lat = (slots: ReturnType<typeof targets>, dow: number, pattern: string) =>
    slots.filter((s) => s.dayOfWeek === dow && s.pattern === pattern).map((s) => s.laterality)

  it('60 min: schwer beidbeinig, Gegenmuster einbeinig, je Woche Knie und Hinge einbeinig', () => {
    const slots = targets(mkLayout([
      { dow: 1, minutes: 60, blocks: [lead('hinge', 'knee_dominant')] },
      { dow: 3, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal']])] },
      { dow: 5, minutes: 60, blocks: [block('lower_strength', [['knee_dominant', 'normal']])] },
    ]))
    expect(lat(slots, 1, 'hinge')).toEqual(['bilateral'])
    expect(lat(slots, 1, 'knee_dominant')).toEqual(['unilateral'])
    expect(lat(slots, 3, 'hinge')).toEqual(['unilateral'])
    expect(lat(slots, 5, 'knee_dominant')).toEqual(['bilateral'])
  })
  it('60 min, nur ein Knie-Platz (Tennis, BJJ): beidbeinig vor dem einbeinigen Gegenmuster', () => {
    const slots = targets(mkLayout([
      { dow: 3, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal']])] },
      { dow: 5, minutes: 60, blocks: [lead('hinge', 'knee_dominant')] },
    ]))
    expect(lat(slots, 5, 'knee_dominant')).toEqual(['bilateral'])
    expect(lat(slots, 3, 'hinge')).toEqual(['unilateral'])
  })
  it('60 min ohne schweren Slot (Volleyball): je Muster zuerst beidbeinig, Gegenmuster einbeinig', () => {
    const slots = targets(mkLayout([
      { dow: 1, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal'], ['knee_dominant', 'normal']])] },
      { dow: 4, minutes: 60, blocks: [block('lower_strength', [['knee_dominant', 'normal']])] },
    ]))
    expect(lat(slots, 1, 'hinge')).toEqual(['bilateral'])
    expect(lat(slots, 1, 'knee_dominant')).toEqual(['unilateral'])
    expect(lat(slots, 4, 'knee_dominant')).toEqual(['bilateral'])
  })
  it('60 min: weitere freie Plätze nehmen die seltenere Seitigkeit ihres Musters, Gleichstand beidbeinig', () => {
    const slots = targets(mkLayout([
      { dow: 1, minutes: 60, blocks: [lead('knee_dominant', 'hinge')] },
      { dow: 3, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal']])] },
      { dow: 5, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal']])] },
    ]))
    expect(lat(slots, 1, 'hinge')).toEqual(['unilateral'])
    expect(lat(slots, 3, 'hinge')).toEqual(['bilateral'])
    expect(lat(slots, 5, 'hinge')).toEqual(['bilateral'])
  })
  it('45 min: beidbeinig, ab 2 Unterkörper-Tagen einer einbeinig (bevorzugt ohne schweren Slot)', () => {
    const slots = targets(mkLayout([
      { dow: 1, minutes: 45, blocks: [lead('hinge', 'knee_dominant')] },
      { dow: 3, minutes: 45, blocks: [block('lower_strength', [['knee_dominant', 'normal']])] },
    ]))
    expect(lat(slots, 1, 'knee_dominant')).toEqual(['bilateral'])
    expect(lat(slots, 3, 'knee_dominant')).toEqual(['unilateral'])
    const one = targets(mkLayout([{ dow: 1, minutes: 45, blocks: [lead('hinge', 'knee_dominant')] }]))
    expect(one.every((s) => s.laterality === 'bilateral')).toBe(true)
  })
  it('Überkopf aus den Daten (strength_balance/overhead), ein Slot je Woche', () => {
    const layout = mkLayout([1, 3].map((dow) => ({ dow, minutes: 60, blocks: [block('upper_strength', [['push_vertical', 'normal'], ['pull_horizontal', 'normal']])] })))
    expect(targets(layout, true).filter((s) => s.overhead)).toHaveLength(1)
    expect(targets(layout, false).some((s) => s.overhead)).toBe(false)
  })
  it('fehlt eine Unterkörper-Kombination in Block A, hat sie in Block B Vorrang (Tennis)', () => {
    const layout = mkLayout([
      { dow: 3, minutes: 60, blocks: [block('lower_strength', [['hinge', 'normal']])] },
      { dow: 5, minutes: 60, blocks: [lead('hinge', 'knee_dominant')] },
    ])
    // A: Knie beidbeinig, Hinge einbeinig → Knie einbeinig fehlt.
    expect(lat(targets(layout), 5, 'knee_dominant')).toEqual(['bilateral'])
    const b = targets(layout, false, 'B')
    expect(lat(b, 5, 'knee_dominant')).toEqual(['unilateral'])
    expect(lat(b, 5, 'hinge')).toEqual(['bilateral'])
  })
})

describe('lateralityPreferred', () => {
  const squat = ex({ slug: 'back_squat', laterality: 'bilateral', load_class: 3 })
  const goblet = ex({ slug: 'bodyweight_squat', laterality: 'bilateral', load_class: 1 })
  const bss = ex({ slug: 'bulgarian_split_squat', laterality: 'unilateral', load_class: 2 })
  const swing = ex({ slug: 'kettlebell_swing', laterality: 'bilateral', power_type: 'ballistic', load_class: 2 })
  const heavyKnee = { role: 'kraft' as const, pattern: 'knee_dominant', emphasis: 'heavy' as const, laterality: 'bilateral' as const }
  it('schwer beidbeinig; ohne beidbeinige Last darf einbeinig mit', () => {
    expect(lateralityPreferred([squat, bss], heavyKnee)).toEqual([squat])
    expect(lateralityPreferred([goblet, bss], heavyKnee)).toEqual([goblet, bss])
    expect(lateralityPreferred([goblet, bss], { ...heavyKnee, pattern: 'hinge' })).toEqual([goblet])
  })
  it('Swings zählen nicht', () => {
    expect(lateralityPreferred([swing], { role: 'kraft', pattern: 'hinge', emphasis: 'normal', laterality: 'bilateral' })).toEqual([])
  })
})

describe('Rotation im Plyo-Block (18.12.)', () => {
  const lowerSwing = { role: 'plyo' as const, plyoVariant: 'lower' as const, quotaKey: 'swing' }
  const plate = ex({ slug: 'rotational_plate_swing', roles: ['plyo'], category_slug: 'strength', power_type: 'ballistic', plyo_direction: 'rotational', rotation_lower_body_driven: true })
  const throwLegs = ex({ slug: 'rotational_med_ball_throw', roles: ['plyo'], category_slug: 'upper_body_plyometrics', power_type: 'ballistic', plyo_direction: 'rotational', rotation_lower_body_driven: true })
  const slam = ex({ slug: 'rotational_med_ball_slam', roles: ['plyo'], category_slug: 'upper_body_plyometrics', power_type: 'ballistic', plyo_direction: 'rotational' })
  const kbSwing = ex({ slug: 'kettlebell_swing', roles: ['plyo'], category_slug: 'strength', power_type: 'ballistic', plyo_direction: 'horizontal' })
  it('Unterkörper-Schwung-Platz: nur Rotation aus Beinen/Hüfte (Flag), Oberkörper-Würfe nicht', () => {
    expect(fillsSlot(plate, lowerSwing)).toBe(true)
    expect(fillsSlot(throwLegs, lowerSwing)).toBe(true)
    expect(fillsSlot(slam, lowerSwing)).toBe(false)
    expect(fillsSlot(kbSwing, lowerSwing)).toBe(true)
    expect(fillsSlot(slam, { ...lowerSwing, plyoVariant: 'upper' })).toBe(true)
  })
})
