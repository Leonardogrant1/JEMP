import { describe, it, expect } from 'vitest'
import { applyMatchDayRules, daysUntilGame } from '../../v2/match-day'
import { buildWeekLayout, type PlannedWorkoutBlock, type WeekLayout, type WeekLayoutInput } from '../../week-layout'
import { fillsSlot, powerKind } from '../candidates'
import { buildSlots } from '../slots'
import { applyStep, emptyDayFill, type FillEnv } from '../fill'
import { ex } from './helpers'

const blk = (block_type: string, over: Partial<PlannedWorkoutBlock> = {}): PlannedWorkoutBlock =>
  ({ block_type, variant: null, emphasis: 'normal', ...over } as PlannedWorkoutBlock)
const heavyLower = () => blk('lower_strength', { emphasis: 'heavy', patterns: [{ pattern: 'knee_dominant', emphasis: 'heavy' }, { pattern: 'hinge', emphasis: 'normal' }] })
const heavyUpper = () => blk('upper_strength', { emphasis: 'heavy', patterns: [{ pattern: 'push_vertical', emphasis: 'heavy' }, { pattern: 'pull_horizontal', emphasis: 'normal' }] })
const fullDay = () => [blk('warmup'), blk('plyo', { variant: 'lower' }), heavyLower(), heavyUpper(), blk('core'), blk('accessory'), blk('optional'), blk('cooldown')]

describe('Spieltags-Regeln (MD-1/MD-2, 18.12.)', () => {
  it('Tage bis zum nächsten Spiel, auch über das Wochenende', () => {
    expect(daysUntilGame(5, [6])).toBe(1)
    expect(daysUntilGame(4, [6])).toBe(2)
    expect(daysUntilGame(7, [1])).toBe(1)
    expect(daysUntilGame(3, [])).toBe(Infinity)
  })
  it('MD-1: nur Warm-up, Oberkörper ohne schweren Slot, Core, Cool-down', () => {
    const plan = applyMatchDayRules(new Map([[5, fullDay()]]), [6], [])
    const day = plan.get(5)!
    expect(day.map((b) => b.block_type)).toEqual(['warmup', 'upper_strength', 'core', 'cooldown'])
    const upper = day[1]
    expect(upper.emphasis).toBe('normal')
    expect(upper.patterns!.every((p) => p.emphasis === 'normal')).toBe(true)
  })
  it('MD-2: Unterkörper höchstens moderat, Plyo ohne Max-Sprünge; Oberkörper bleibt', () => {
    const day = applyMatchDayRules(new Map([[4, fullDay()]]), [6], []).get(4)!
    const lower = day.find((b) => b.block_type === 'lower_strength')!
    expect(lower.emphasis).toBe('normal')
    expect(lower.patterns!.every((p) => p.emphasis === 'normal')).toBe(true)
    expect(day.find((b) => b.block_type === 'plyo')!.exclude_power_kinds).toEqual(['max_jump'])
    expect(day.find((b) => b.block_type === 'upper_strength')!.emphasis).toBe('heavy')
  })
  it('weiter weg vom Spiel und ohne Spiel: unverändert', () => {
    const input = new Map([[1, fullDay()]])
    expect(applyMatchDayRules(input, [6], []).get(1)).toEqual(fullDay())
    expect(applyMatchDayRules(input, [], []).get(1)).toEqual(fullDay())
  })
  it('Plyo-Platz mit Ausschluss nimmt keinen Max-Sprung', () => {
    const boxJump = ex({ slug: 'box_jump', roles: ['plyo'], category_slug: 'lower_body_plyometrics', power_type: 'plyometric', plyo_direction: 'vertical' })
    const spec = { role: 'plyo' as const, plyoVariant: 'lower' as const, dimension: 'power_type' as const }
    const kind = powerKind(boxJump)!
    expect(fillsSlot(boxJump, spec)).toBe(true)
    expect(fillsSlot(boxJump, { ...spec, excludePowerKinds: [kind] })).toBe(false)
    expect(fillsSlot(boxJump, { ...spec, excludePowerKinds: ['swing'].filter((k) => k !== kind) })).toBe(true)
  })
  it('Wochenaufbau (v3): Spiel Sa, Training Mo/Mi/Fr — Fr ohne Unterkörper und Plyo, schwer früh, MD-1/MD-2 reduziert', () => {
    const input: WeekLayoutInput = {
      available_days: [1, 3, 5], session_minutes: 60, load_profile: 'medium',
      pillar_levels: { strength: 2, lower_body_plyometrics: 2, upper_body_plyometrics: 1, mobility: 1, conditioning: 1, sprints: 1, cod: 1 },
      weekly_schedule: { notes: null, sessions: [
        { day_of_week: 2, type: 'team_training', intensity: 6 }, { day_of_week: 4, type: 'team_training', intensity: 6 },
        { day_of_week: 6, type: 'game', intensity: 9 },
      ] },
      sport_group_name: 'team_sports', match_day_rules: true,
    } as unknown as WeekLayoutInput
    const layout = buildWeekLayout(input)
    const fri = layout.workouts.find((w) => w.day_of_week === 5)!
    expect(fri.blocks.some((b) => b.block_type === 'lower_strength' || b.block_type === 'plyo')).toBe(false)
    expect(fri.blocks.some((b) => b.emphasis === 'heavy' || (b.patterns ?? []).some((p) => p.emphasis === 'heavy'))).toBe(false)
    const heavyLowerDays = layout.workouts.filter((w) => w.blocks.some((b) => b.block_type === 'lower_strength'
      && (b.patterns ?? []).some((p) => p.emphasis === 'heavy'))).map((w) => w.day_of_week)
    // Schwerer Unterkörper nur ≥ 3 Tage vor dem Spiel, der früheste Trainingstag zuerst.
    expect(heavyLowerDays[0]).toBe(1)
    expect(heavyLowerDays.every((d) => daysUntilGame(d, [6]) >= 3)).toBe(true)
    // Spielwoche: nur ein schwerer Beintag (18.12.).
    expect(heavyLowerDays).toEqual([1])
    expect(layout.placement.days.find((d) => d.day_of_week === 5)!.dose).toBe('maintenance')
    expect(layout.placement.days.find((d) => d.day_of_week === 1)!.dose).toBe('normal')
    // Basketball (Upper darf spielnah schwer): MD-1 zählt nicht als schwerer Tag — Beine am Montag.
    const bb = buildWeekLayout({ ...input, pillar_levels: { ...input.pillar_levels, strength: 1 } })
    const lowerHeavy = bb.workouts.filter((w) => w.blocks.some((b) => b.block_type === 'lower_strength' && (b.patterns ?? []).some((p) => p.emphasis === 'heavy')))
    expect(lowerHeavy.map((w) => w.day_of_week)[0]).toBe(1)
    // Plyo-Säule 3 (Basketball): der Plyo-Haupttag nimmt nicht den einzigen schweren Beintag.
    const jump = buildWeekLayout({ ...input, pillar_levels: { ...input.pillar_levels, lower_body_plyometrics: 3 } })
    expect(jump.workouts.filter((w) => w.blocks.some((b) => b.block_type === 'lower_strength'
      && (b.patterns ?? []).some((p) => p.emphasis === 'heavy'))).map((w) => w.day_of_week)).toEqual([1])
    expect(layout.placement.days.find((d) => d.day_of_week === 5)!.days_to_game).toBe(1)
    // Ohne Schalter (v2): Wochenaufbau wie bisher.
    const v2 = buildWeekLayout({ ...input, match_day_rules: undefined })
    expect(v2.placement.days.find((d) => d.day_of_week === 5)!.dose).toBe('normal')
  })
  it('Spielwoche: höchstens ein schwerer Unterkörper-Tag, möglichst früh; MD-2 ohne Finisher', () => {
    const input = {
      available_days: [1, 2, 4, 5], session_minutes: 90, load_profile: 'medium',
      pillar_levels: { strength: 3, lower_body_plyometrics: 1, upper_body_plyometrics: 1, mobility: 1, conditioning: 3, sprints: 1, cod: 1 },
      weekly_schedule: { notes: null, sessions: [{ day_of_week: 6, type: 'game', intensity: 9 }] },
      sport_group_name: 'team_sports', match_day_rules: true,
    } as unknown as WeekLayoutInput
    const layout = buildWeekLayout(input)
    const heavyLowerDays = layout.workouts.filter((w) => w.blocks.some((b) => b.block_type === 'lower_strength'
      && (b.emphasis === 'heavy' || (b.patterns ?? []).some((p) => p.emphasis === 'heavy')))).map((w) => w.day_of_week)
    expect(heavyLowerDays).toHaveLength(1)
    expect(daysUntilGame(heavyLowerDays[0], [6])).toBeGreaterThanOrEqual(4)
    for (const d of layout.placement.days) {
      if (d.carries_conditioning_finisher) expect(daysUntilGame(d.day_of_week, [6])).toBeGreaterThan(2)
    }
  })
  it('MD-2: höchstens 2 Unterkörper-Übungen inkl. Accessory/Kür', () => {
    const md2 = [blk('warmup'), blk('lower_strength', { patterns: [{ pattern: 'hinge', emphasis: 'normal' }, { pattern: 'knee_dominant', emphasis: 'normal' }] }),
      heavyUpper(), blk('core'), blk('accessory'), blk('optional'), blk('cooldown')]
    const layout = {
      placement: { days: [{ day_of_week: 4, session_type: 'training', minutes: 60, dose: 'maintenance', carries_sprint_block: false,
        carries_conditioning_finisher: false, heavy_lower: false, suppress_micro_dose: false, days_to_game: 2 }], carrier: 'none', notes: [] },
      workouts: [{ day_of_week: 4, blocks: md2, dropped: [], estimated_minutes: 60 }], carrier: 'none', notes: [],
    } as unknown as WeekLayout
    const slots = buildSlots(layout).filter((s) => s.weekBlock === 'A')
    expect(slots.filter((s) => s.blockType === 'accessory' || s.blockType === 'optional').every((s) => s.notLowerBody)).toBe(true)
    expect(slots.filter((s) => s.blockType === 'lower_strength')).toHaveLength(2)
    const ham = ex({ slug: 'nordic', roles: ['accessory'], focus: 'hamstring', body_region: 'hamstring' } as never)
    const neck = ex({ slug: 'neck', roles: ['accessory'], focus: 'nacken', body_region: 'neck' } as never)
    expect(fillsSlot(ham, { role: 'accessory', notLowerBody: true })).toBe(false)
    expect(fillsSlot(neck, { role: 'accessory', notLowerBody: true })).toBe(true)
    // Auffüllen: keine leichte Unterkörper-Ergänzung, neue Accessory ohne Unterkörper.
    const env: FillEnv = { layout, baseSlots: buildSlots(layout), quotaBySlot: new Map(), lookup: () => 1, plyoCap: () => 3 }
    const c = { beginner: false, dayBeforeGame: false, reduced: true, carriesFinisher: false, pillar: { plyo: 0, strength: 2, mobility: 1, conditioning: 1 } }
    const at = { weekBlock: 'A' as const, dow: 4 }
    const kraft = applyStep('kraft', emptyDayFill(), at, c, env, [])
    expect(kraft?.extraSlots.some((s) => s.blockType === 'lower_strength') ?? false).toBe(false)
    expect(applyStep('accessory', emptyDayFill(), at, c, env, [])!.extraSlots[0].notLowerBody).toBe(true)
  })
})
