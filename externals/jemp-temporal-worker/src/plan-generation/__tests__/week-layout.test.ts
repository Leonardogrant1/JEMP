import { describe, it, expect } from 'vitest'
import { circularDayDistance, effectiveSpeedLevel, allocateDays, placeWeek, planWorkoutBlocks, estimateMinutes, applyScalingLevers, buildWeekLayout } from '../week-layout'
import { BLOCK_MINUTES, blockMinutes, contentBlockCount, PRIMARY_ROTATION } from '../week-layout-constants'
import { composeWeek } from '../v2/composition'
import { planDays, type PillarLevels as DayPillarLevels } from '../day-plan'

describe('contentBlockCount (§1.2 Session-Größe)', () => {
  it('staffelt die Content-Blockzahl nach Dauer', () => {
    expect(contentBlockCount(30)).toBe(3)
    expect(contentBlockCount(45)).toBe(4)
    expect(contentBlockCount(60)).toBe(5)
    expect(contentBlockCount(90)).toBe(6)
  })
  it('Schwellen: <=30→3, <=45→4, <=60→5, sonst 6', () => {
    expect(contentBlockCount(40)).toBe(4)
    expect(contentBlockCount(75)).toBe(6)
  })
  it('PRIMARY_ROTATION ist lower/push/pull', () => {
    expect(PRIMARY_ROTATION).toEqual(['lower_body', 'push', 'pull'])
  })
})

// Module-scope helper — Task 5's tests reuse it.
const placedWeek = (days: number[], heavy: number) => ({
  carrier: 'none' as const, notes: [] as string[],
  days: days.map((d) => ({
    day_of_week: d, session_type: 'training' as const, minutes: 90, dose: 'normal' as const,
    carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: d === heavy, suppress_micro_dose: false,
  })),
})

const schedule = (sessions: Array<{ day_of_week: number; type: 'team_training' | 'game' | 'tournament' | 'individual_training'; intensity: number }>) =>
  ({ sessions, notes: null })

describe('circularDayDistance', () => {
  it('measures forward distance across the week boundary', () => {
    expect(circularDayDistance(7, 2)).toBe(2) // Sun -> Tue
    expect(circularDayDistance(1, 7)).toBe(6) // Mon -> Sun
    expect(circularDayDistance(3, 3)).toBe(0)
  })
})

describe('effectiveSpeedLevel', () => {
  it('is the max of sprints and cod', () => {
    expect(effectiveSpeedLevel({ sprints: 1, cod: 3 }, false)).toBe(3)
  })
  it('club coverage damps sprints but not cod', () => {
    expect(effectiveSpeedLevel({ sprints: 3, cod: 2 }, true)).toBe(2)
    expect(effectiveSpeedLevel({ sprints: 3, cod: 1 }, true)).toBe(1)
  })
  it('absent pillars count as zero', () => {
    expect(effectiveSpeedLevel({}, false)).toBe(0)
  })
})

describe('allocateDays (§2.1a)', () => {
  const base = { weekly_schedule: schedule([]), sprints_covered_by_club: false, session_minutes: 60 }

  it('level 3 reserves a guaranteed speed day', () => {
    const a = allocateDays({ ...base, available_days: [1, 3, 5, 7], load_profile: 'low', pillar_levels: { sprints: 3 } })
    expect(a).toMatchObject({ workouts: 3, speed_days: 1, carrier: 'standalone' })
  })
  it('level 2 only takes a surplus day over the cap', () => {
    const surplus = allocateDays({ ...base, available_days: [1, 3, 5, 7], load_profile: 'medium', pillar_levels: { sprints: 2 } })
    expect(surplus).toMatchObject({ workouts: 3, speed_days: 1, carrier: 'standalone' })
    const noSurplus = allocateDays({ ...base, available_days: [1, 3, 5, 7], load_profile: 'low', pillar_levels: { sprints: 2 } })
    // Sprints immer standalone (QA 09.10.): ohne Extra-Tag nur Mikro-Dosis, nie integrierter Block
    expect(noSurplus).toMatchObject({ workouts: 4, speed_days: 0, carrier: 'micro' })
  })
  it('level 3 with only 2 days degrades to micro dose — never an integrated sprint block', () => {
    const a = allocateDays({ ...base, available_days: [2, 5], load_profile: 'high', pillar_levels: { sprints: 3 } })
    expect(a).toMatchObject({ workouts: 2, speed_days: 0, carrier: 'micro' })
  })
  it('level 1 is micro-dose only; level 0 is none', () => {
    expect(allocateDays({ ...base, available_days: [1, 4], load_profile: 'low', pillar_levels: { sprints: 1 } }).carrier).toBe('micro')
    expect(allocateDays({ ...base, available_days: [1, 4], load_profile: 'low', pillar_levels: {} }).carrier).toBe('none')
  })
  it('level 3 gets a second speed day only from a second surplus day', () => {
    const a = allocateDays({ ...base, available_days: [1, 2, 4, 6], load_profile: 'high', pillar_levels: { sprints: 3 } })
    // cap high = 2 workouts; 4 days: 1 guaranteed speed + 1 surplus -> 2 speed days
    expect(a).toMatchObject({ workouts: 2, speed_days: 2 })
  })
  it('conditioning level 2 gets an own day only at low load with a day to spare', () => {
    const yes = allocateDays({ ...base, available_days: [1, 2, 3, 4, 6, 7], load_profile: 'low', pillar_levels: { conditioning: 2 } })
    expect(yes.conditioning_day).toBe(true)
    const highLoad = allocateDays({ ...base, available_days: [1, 2, 4, 6, 7], load_profile: 'high', pillar_levels: { conditioning: 2 } })
    expect(highLoad.conditioning_day).toBe(false)
  })
  it('mobility day flag from level >= 2 (consumes no available day)', () => {
    const a = allocateDays({ ...base, available_days: [1, 4], load_profile: 'low', pillar_levels: { mobility: 2 } })
    expect(a).toMatchObject({ workouts: 2, mobility_day: true })
  })
})

describe('placeWeek (§2.1b)', () => {
  it('places the worked spec example: soccer, club Tue/Thu, game Sat', () => {
    const input = {
      available_days: [1, 3, 5, 7], load_profile: 'medium' as const,
      pillar_levels: { sprints: 2 as const, strength: 2 as const }, sprints_covered_by_club: false,
      session_minutes: 60,
      weekly_schedule: schedule([
        { day_of_week: 2, type: 'team_training', intensity: 6 },
        { day_of_week: 4, type: 'team_training', intensity: 6 },
        { day_of_week: 6, type: 'game', intensity: 10 },
      ]),
    }
    const placed = placeWeek(input, allocateDays(input))
    const byType = Object.fromEntries(placed.days.map((d) => [d.session_type + ':' + d.day_of_week, d]))
    expect(byType['speed:1']).toBeDefined()                       // Monday, MD-5
    const heavy = placed.days.find((d) => d.heavy_lower)
    expect(heavy?.day_of_week).toBe(3)                            // Wednesday
    expect(placed.days.find((d) => d.day_of_week === 5)?.heavy_lower).toBe(false) // Friday light
    expect(placed.days.find((d) => d.session_type === 'speed')?.dose).toBe('maintenance') // game week
  })

  it('places speed respecting 72h across the week boundary', () => {
    // Game Tuesday (2): Sunday (7) is 2 days before -> illegal; Wednesday (3) is fine.
    const input = {
      available_days: [3, 7], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 2, type: 'game', intensity: 10 }]),
    }
    const alloc = { workouts: 2, speed_days: 1, conditioning_day: false, mobility_day: false, carrier: 'standalone' as const }
    const placed = placeWeek(input, alloc)
    expect(placed.days.find((d) => d.session_type === 'speed')?.day_of_week).toBe(3)
  })

  it('places the speed day without environment preference (Sprint-Env-Fix 09.10.: immer outdoor)', () => {
    // Bei gleichen Minuten gewinnt der niedrigste legale Tag — eine
    // "sprinttaugliche" Tages-Umgebung ist kein Kriterium mehr.
    const input = {
      available_days: [1, 3, 5], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const alloc = { workouts: 2, speed_days: 1, conditioning_day: false, mobility_day: false, carrier: 'standalone' as const }
    const placed = placeWeek(input, alloc)
    expect(placed.days.find((d) => d.session_type === 'speed')?.day_of_week).toBe(1)
  })

  it('english week degrades carrier to integrated', () => {
    const input = {
      available_days: [1, 4], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([
        { day_of_week: 3, type: 'game', intensity: 10 },
        { day_of_week: 6, type: 'game', intensity: 10 },
      ]),
    }
    const alloc = { workouts: 1, speed_days: 1, conditioning_day: false, mobility_day: false, carrier: 'standalone' as const }
    const placed = placeWeek(input, alloc)
    expect(placed.carrier).not.toBe('standalone')
    expect(placed.notes.join(' ')).toMatch(/kein legales Fenster|no legal window/i)
  })

  it('suppresses the micro dose within 24h after a speed day', () => {
    const input = {
      available_days: [1, 2, 4, 6], load_profile: 'medium' as const,
      pillar_levels: { sprints: 2 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const placed = placeWeek(input, allocateDays(input))
    const speedDay = placed.days.find((d) => d.session_type === 'speed')!.day_of_week
    const nextDay = placed.days.find((d) => d.session_type === 'training' && circularDayDistance(speedDay, d.day_of_week) === 1)
    if (nextDay) expect(nextDay.suppress_micro_dose).toBe(true)
  })

  it('never puts a sprint block inside a workout — sprints are standalone only (QA 09.10.)', () => {
    const input = {
      available_days: [1, 3], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 6, type: 'game', intensity: 10 }]),
    }
    const alloc = { workouts: 2, speed_days: 0, conditioning_day: false, mobility_day: false, carrier: 'micro' as const }
    const placed = placeWeek(input, alloc)
    expect(placed.days.some((d) => d.carries_sprint_block)).toBe(false)
  })

  it('per-day minutes override the global duration', () => {
    const input = {
      available_days: [1, 4], load_profile: 'low' as const,
      pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
      day_minutes: [{ day_of_week: 4, minutes: 30 }],
      weekly_schedule: schedule([]),
    }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.find((d) => d.day_of_week === 4)?.minutes).toBe(30)
    expect(placed.days.find((d) => d.day_of_week === 1)?.minutes).toBe(60)
  })
})

describe('planWorkoutBlocks (§2.4)', () => {
  it('emits the full block sequence for every workout', () => {
    const plan = planWorkoutBlocks(placedWeek([1, 4], 1))
    expect(plan.get(1)!.map((b) => b.block_type)).toEqual(
      ['warmup','push','pull','lower_body','rotation','plyo','accessory','optional','cooldown'])
  })

  it('rotates push/pull variants across the week and covers both axes', () => {
    const plan = planWorkoutBlocks(placedWeek([1, 4], 1))
    const pushes = [1, 4].map((d) => plan.get(d)!.find((b) => b.block_type === 'push')!.variant)
    expect(new Set(pushes)).toEqual(new Set(['push_vertical', 'push_horizontal']))
    const pulls = [1, 4].map((d) => plan.get(d)!.find((b) => b.block_type === 'pull')!.variant)
    expect(new Set(pulls)).toEqual(new Set(['pull_vertical', 'pull_horizontal']))
  })

  it('gives the heavy day knee_dominant with heavy emphasis, others hinge', () => {
    const plan = planWorkoutBlocks(placedWeek([1, 4], 4))
    const heavyLower = plan.get(4)!.find((b) => b.block_type === 'lower_body')!
    expect(heavyLower).toMatchObject({ variant: 'knee_dominant', emphasis: 'heavy' })
    expect(plan.get(1)!.find((b) => b.block_type === 'lower_body')!).toMatchObject({ variant: 'hinge', emphasis: 'light' })
  })

  it('rotates plyo variants; core-Block ist in rotation verschmolzen (QA 09.10.)', () => {
    const plan = planWorkoutBlocks(placedWeek([1, 3, 5], 1))
    const plyos = [1, 3, 5].map((d) => plan.get(d)!.find((b) => b.block_type === 'plyo')!.variant)
    expect(plyos).toEqual(['maximal', 'submaximal', 'maximal'])
    expect(plan.get(1)!.some((b) => (b.block_type as string) === 'core')).toBe(false)
  })

  it('only plans blocks for training days', () => {
    const input = {
      available_days: [1, 3, 5, 7], load_profile: 'medium' as const,
      pillar_levels: { sprints: 2 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const placement = placeWeek(input, allocateDays(input))
    const plan = planWorkoutBlocks(placement)
    const trainingDays = placement.days.filter((d) => d.session_type === 'training').map((d) => d.day_of_week)
    expect([...plan.keys()].sort()).toEqual(trainingDays.sort())
  })
})

describe('scaling levers (§2.9)', () => {
  const fullBlocks = () => planWorkoutBlocks(placedWeek([1], 1)).get(1)!

  it('estimates the full workout at the sum of its block minutes', () => {
    const blocks = fullBlocks()
    expect(estimateMinutes(blocks, 'normal', false)).toBe(
      blocks.reduce((a, b) => a + BLOCK_MINUTES[b.block_type], 0))
  })

  it('drops blocks until the budget fits, never warmup/cooldown/heavy lower', () => {
    const placement = placedWeek([1], 1)
    placement.days[0].minutes = 45
    const { workouts } = applyScalingLevers(placement, planWorkoutBlocks(placement))
    const w = workouts[0]
    expect(w.estimated_minutes).toBeLessThanOrEqual(45)
    const kept = w.blocks.map((b) => b.block_type)
    expect(kept).toContain('warmup'); expect(kept).toContain('cooldown'); expect(kept).toContain('lower_body')
    expect(w.dropped.length).toBeGreaterThan(0)
    expect(w.dropped.every((d) => d.reason === 'time')).toBe(true)
  })

  it('maintenance dose reduces drops', () => {
    // 50 min: oberhalb der Kompakt-Schwelle, damit maintenance vs normal
    // unterscheidbar bleibt (≤45 skaliert beide identisch).
    const normal = placedWeek([1], 1); normal.days[0].minutes = 50
    const game = placedWeek([1], 1); game.days[0].minutes = 50; (game.days[0] as any).dose = 'maintenance'
    const nDropped = applyScalingLevers(normal, planWorkoutBlocks(normal)).workouts[0].dropped.length
    const gDropped = applyScalingLevers(game, planWorkoutBlocks(game)).workouts[0].dropped.length
    expect(gDropped).toBeLessThan(nDropped)
  })

  // (Drop-Rotation entfernt — composeWeek plant schlank, kein Rotations-Drop mehr; §3.2.)

  it('tiny budget stops at protected floor', () => {
    // 15 min: unter dem kompakten geschützten Kern (Warmup 8 + Lower 7 + Cooldown 4 = 19)
    const placement = placedWeek([1], 1)
    placement.days[0].minutes = 15
    const { workouts, notes } = applyScalingLevers(placement, planWorkoutBlocks(placement))
    const kept = workouts[0].blocks.map((b) => b.block_type)
    expect(kept).toEqual(expect.arrayContaining(['warmup', 'lower_body', 'cooldown']))
    expect(notes.join(' ')).toMatch(/Budget|budget/)
  })

  it('adds the integrated sprint block minutes on the carrier day', () => {
    const blocks = fullBlocks()
    expect(estimateMinutes(blocks, 'normal', true) - estimateMinutes(blocks, 'normal', false)).toBe(12)
  })

  it('kompakt skaliert Content-Blöcke mit 0.7 — Warmup/Cooldown bleiben voll', () => {
    const blocks = fullBlocks()
    const full = estimateMinutes(blocks, 'normal', false)
    const compact = estimateMinutes(blocks, 'normal', false, false, true)
    // Warmup (8) + Cooldown (4) unskaliert, Rest × 0.7
    expect(compact).toBe(Math.round((full - 12) * 0.7 + 12))
  })

  it('30-min-Session behält im Kompakt-Modus einen Oberkörper-Block', () => {
    const placement = placedWeek([1], 1)
    placement.days[0].minutes = 30
    const { workouts } = applyScalingLevers(placement, planWorkoutBlocks(placement))
    const kept = workouts[0].blocks.map((b) => b.block_type)
    expect(workouts[0].estimated_minutes).toBeLessThanOrEqual(30)
    expect(kept.some((b) => b === 'push' || b === 'pull')).toBe(true)
  })
})

describe('buildWeekLayout (golden: spec §2.1b example)', () => {
  const goldenInput = () => ({
    available_days: [1, 3, 5, 7], load_profile: 'medium' as const,
    pillar_levels: { sprints: 2 as const, cod: 1 as const, strength: 2 as const, lower_body_plyometrics: 2 as const, mobility: 2 as const },
    sprints_covered_by_club: false, session_minutes: 60,
    weekly_schedule: schedule([
      { day_of_week: 2, type: 'team_training', intensity: 6 },
      { day_of_week: 4, type: 'team_training', intensity: 6 },
      { day_of_week: 6, type: 'game', intensity: 10 },
    ]),
  })

  it('lays out the soccer week deterministically', () => {
    const layout = buildWeekLayout(goldenInput())
    expect(layout.carrier).toBe('standalone')
    const types = Object.fromEntries(layout.placement.days.map((d) => [d.day_of_week, d.session_type]))
    expect(types[1]).toBe('speed')
    expect(types[3]).toBe('training'); expect(types[5]).toBe('training'); expect(types[7]).toBe('training')
    expect(layout.placement.days.find((d) => d.heavy_lower)?.day_of_week).toBe(3)
    expect(layout.placement.days.some((d) => d.session_type === 'mobility')).toBe(true)
    expect(layout.workouts).toHaveLength(3)
    // Determinism: same input, same output.
    expect(buildWeekLayout(goldenInput())).toEqual(layout)
  })
})

describe('buildWeekLayout composition (§1, Review Focus 3)', () => {
  it('Sessions ≤ contentBlockCount, genau 1 heavy-Primary, kein rotation-Block', () => {
    const input = {
      available_days: [1, 2, 4, 6], load_profile: 'low' as const,
      pillar_levels: { strength: 2 as const, lower_body_plyometrics: 2 as const, conditioning: 1 as const },
      sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const layout = buildWeekLayout(input)
    for (const w of layout.workouts) {
      const content = w.blocks.filter((b) => b.block_type !== 'warmup' && b.block_type !== 'cooldown')
      expect(content.length).toBeLessThanOrEqual(5) // 60min → 5
      expect(content.filter((b) => (b as any).emphasis === 'heavy').length).toBe(1)
      expect(content.some((b) => b.block_type === 'rotation')).toBe(false)
    }
  })
})

describe('review fixes (phase 2a final review)', () => {
  it('C1: unplaceable speed days never become extra workouts beyond the cap', () => {
    // high load (cap 2), sprints 3, games Wed+Sun: only one legal speed window.
    const input = {
      available_days: [1, 2, 4, 6], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([
        { day_of_week: 3, type: 'game', intensity: 10 },
        { day_of_week: 7, type: 'game', intensity: 10 },
      ]),
    }
    const alloc = allocateDays(input)
    const placed = placeWeek(input, alloc)
    const trainingCount = placed.days.filter((d) => d.session_type === 'training').length
    expect(trainingCount).toBeLessThanOrEqual(alloc.workouts)
    // Rev. 2 (24.12.): nicht mehr von hinten — Di (MD-1, Nachbar von Mo) entfällt mit Grund
    expect(placed.notes.join(' ')).toMatch(/Tag 2 .*Belastungs-Limit.*md1/)
  })

  it('C2: game days inside available_days are never scheduled', () => {
    const input = {
      available_days: [1, 3, 6], load_profile: 'low' as const,
      pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 6, type: 'game', intensity: 10 }]),
    }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.some((d) => d.day_of_week === 6)).toBe(false)
  })

  it('I1: silent 72h heavy fallback now emits a note', () => {
    // Game Wednesday; training Mon+Tue are both <72h before it.
    const input = {
      available_days: [1, 2], load_profile: 'high' as const,
      pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 3, type: 'game', intensity: 10 }]),
    }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.some((d) => d.heavy_lower)).toBe(true)
    expect(placed.notes.join(' ')).toMatch(/Heavy-Lower/)
  })

  it('I2: english week with no 72h-safe workout day degrades to micro, not integrated', () => {
    const input = {
      available_days: [1, 4], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([
        { day_of_week: 3, type: 'game', intensity: 10 },
        { day_of_week: 6, type: 'game', intensity: 10 },
      ]),
    }
    const alloc = { workouts: 2, speed_days: 1, conditioning_day: false, mobility_day: false, carrier: 'standalone' as const }
    const placed = placeWeek(input, alloc)
    expect(placed.carrier).toBe('micro')
    expect(placed.days.some((d) => d.carries_sprint_block)).toBe(false)
  })

  it('I4: heavy lower avoids the morning after the match when alternatives exist, notes otherwise', () => {
    const input = {
      available_days: [5, 7], load_profile: 'high' as const,
      pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 6, type: 'game', intensity: 10 }]),
    }
    const placed = placeWeek(input, allocateDays(input))
    // Friday is <72h pre-game, Sunday is MD+1 — compromise is unavoidable, but it must be noted.
    expect(placed.notes.join(' ')).toMatch(/Heavy-Lower/)
  })

  it('I5: allocated mobility falls back to a training day instead of vanishing', () => {
    const input = {
      available_days: [1, 2, 3, 4, 5, 6, 7], load_profile: 'low' as const,
      pillar_levels: { mobility: 2 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.some((d) => d.session_type === 'mobility')).toBe(true)
    expect(placed.notes.join(' ')).toMatch(/Mobility/)
  })

  // (I6/I4 entfernt — pillar-level-Drop-Priorität abgelöst durch das
  //  focusBlockBudget-Clamp in composition.ts; Schwerpunkt-Schutz dort getestet.)
})

describe('conditioning finisher (integrated carrier)', () => {
  const base = {
    available_days: [1, 4], load_profile: 'medium' as const,
    sprints_covered_by_club: false, session_minutes: 60,
    weekly_schedule: schedule([]),
  }
  it('flags one training day when conditioning >= 2 has no own day', () => {
    const input = { ...base, pillar_levels: { conditioning: 2 as const } }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.filter((d) => (d as any).carries_conditioning_finisher).length).toBe(1)
  })
  it('level 2 never fires at high weekly load (club covers it); level 3 pierces', () => {
    const damped = { ...base, load_profile: 'high' as const, pillar_levels: { conditioning: 2 as const } }
    const placedDamped = placeWeek(damped, allocateDays(damped))
    expect(placedDamped.days.some((d) => (d as any).carries_conditioning_finisher)).toBe(false)
  })
  it('never lands on the sprint-carrier day', () => {
    const input = { ...base, pillar_levels: { conditioning: 2 as const, sprints: 2 as const } }
    const placed = placeWeek(input, allocateDays(input))
    const finisher = placed.days.find((d) => (d as any).carries_conditioning_finisher)
    expect(finisher?.carries_sprint_block).toBe(false)
  })
  it('keeps the session inside its minute budget (finisher minutes included)', () => {
    const input = { ...base, pillar_levels: { conditioning: 2 as const } }
    const layout = buildWeekLayout(input)
    for (const w of layout.workouts) {
      const day = layout.placement.days.find((d) => d.day_of_week === w.day_of_week)!
      expect(w.estimated_minutes).toBeLessThanOrEqual(day.minutes)
    }
    // (Vergleich "Finisher-Tag droppt mehr" entfernt — composeWeek plant schlank,
    //  der Finisher passt ins Budget, ohne dass gedroppt werden muss.)
    expect(layout.placement.days.some((d) => (d as any).carries_conditioning_finisher)).toBe(true)
  })
})

describe('review follow-up: cap low=5 and level-3 conditioning pierces damping', () => {
  it('low load allows 5 workouts', () => {
    const input = {
      available_days: [1, 2, 3, 5, 6], load_profile: 'low' as const,
      pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    expect(allocateDays(input).workouts).toBe(5)
  })
  it('high-load fighter with conditioning level 3 gets at least the finisher', () => {
    const input = {
      available_days: [1, 4], load_profile: 'high' as const,
      pillar_levels: { conditioning: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([
        { day_of_week: 2, type: 'team_training', intensity: 9 },
        { day_of_week: 5, type: 'team_training', intensity: 9 },
      ]),
    }
    const placed = placeWeek(input, allocateDays(input))
    expect(placed.days.some((d) => d.carries_conditioning_finisher)).toBe(true)
  })
  it('level-3 conditioning takes an own day from surplus even at medium load', () => {
    const input = {
      available_days: [1, 2, 4, 6], load_profile: 'medium' as const,
      pillar_levels: { conditioning: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    expect(allocateDays(input).conditioning_day).toBe(true)
  })
  it('level-2 conditioning stays damped at high load (no finisher, no day)', () => {
    const input = {
      available_days: [1, 4], load_profile: 'high' as const,
      pillar_levels: { conditioning: 2 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([]),
    }
    const alloc = allocateDays(input)
    const placed = placeWeek(input, alloc)
    expect(alloc.conditioning_day).toBe(false)
    expect(placed.days.some((d) => d.carries_conditioning_finisher)).toBe(false)
  })
})

describe('flexible_window (Spec 2026-10-09: Sprint/Mobility als Wochen-To-do)', () => {
  it('Speed-Tag trägt das legale Fenster: alle 7 Tage minus Spieltag minus <72h davor', () => {
    const input = {
      available_days: [1, 3, 5], load_profile: 'high' as const,
      pillar_levels: { sprints: 3 as const }, sprints_covered_by_club: false, session_minutes: 60,
      weekly_schedule: schedule([{ day_of_week: 6, type: 'game', intensity: 10 }]),
    }
    const placed = placeWeek(input, allocateDays(input))
    const speedDay = placed.days.find((d) => d.session_type === 'speed')!
    // Spiel Samstag(6): illegal sind 4,5 (<72h) und 6 selbst; Mittwoch(3) ist
    // exakt 72h davor und damit legal (bestehende speedLegal-Semantik) → {1,2,3,7}
    expect([...(speedDay as any).flexible_window].sort()).toEqual([1, 2, 3, 7])
  })

  it('Mobility-Tag trägt alle 7 Tage als Fenster; Workouts bleiben gepinnt (kein Fenster)', () => {
    const input = {
      available_days: [1, 3, 5], load_profile: 'low' as const,
      pillar_levels: { mobility: 2 as const, strength: 2 as const }, sprints_covered_by_club: false,
      session_minutes: 60, weekly_schedule: schedule([]),
    }
    const placed = placeWeek(input, allocateDays(input))
    const mob = placed.days.find((d) => d.session_type === 'mobility')!
    expect((mob as any).flexible_window).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const d of placed.days.filter((x) => x.session_type === 'training')) {
      expect((d as any).flexible_window).toBeUndefined()
    }
  })
})

describe('strength block minutes (Spec 2026-10-10)', () => {
  it('estimateMinutes kennt lower_strength/upper_strength', () => {
    const blocks = [
      { block_type: 'warmup', variant: null, emphasis: 'normal' },
      { block_type: 'lower_strength', variant: null, emphasis: 'heavy' },
      { block_type: 'upper_strength', variant: null, emphasis: 'normal' },
      { block_type: 'cooldown', variant: null, emphasis: 'normal' },
    ] as any
    // 8 + 10 + 12 + 4 = 34
    expect(estimateMinutes(blocks, 'normal', false)).toBe(34)
  })

  it('blockMinutes skaliert Kraftblöcke nach Pattern-Zahl (Kompakt-Begleitblock = 1 Pattern)', () => {
    expect(blockMinutes({ block_type: 'upper_strength', variant: null, emphasis: 'normal', patterns: [{ pattern: 'pull_vertical', emphasis: 'normal' }] } as any)).toBe(6)
    expect(blockMinutes({ block_type: 'upper_strength', variant: null, emphasis: 'heavy', patterns: [{ pattern: 'push_vertical', emphasis: 'heavy' }, { pattern: 'pull_horizontal', emphasis: 'normal' }] } as any)).toBe(12)
    expect(blockMinutes({ block_type: 'core', variant: null, emphasis: 'normal' } as any)).toBe(5)
  })

  it('estimateMinutes nutzt die Pattern-Skalierung (Pull-only-Begleit zählt 6, nicht 12)', () => {
    const blocks = [
      { block_type: 'upper_strength', variant: null, emphasis: 'normal', patterns: [{ pattern: 'pull_vertical', emphasis: 'normal' }] },
    ] as any
    expect(estimateMinutes(blocks, 'normal', false)).toBe(6)
  })
})

describe('Kraft-Floor im Sanity-Clamp (Review-Fix 10.10.)', () => {
  it('Säulen-Lead-Tag mit Sprint-Block + Finisher auf 35 min: der letzte Kraftblock überlebt den Clamp', () => {
    // Reviewer-Repro: Plyo-Lead dämpft den Kraft-Lead auf normal → ohne Schutz
    // droppt der Minuten-Clamp BEIDE Kraftblöcke (nur warmup+plyo+cooldown übrig).
    const days = [
      { day_of_week: 2, session_type: 'training' as const, minutes: 35, dose: 'normal' as const,
        carries_sprint_block: true, carries_conditioning_finisher: true, heavy_lower: false, suppress_micro_dose: false },
      { day_of_week: 5, session_type: 'training' as const, minutes: 60, dose: 'normal' as const,
        carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: true, suppress_micro_dose: false },
    ]
    const placement = { days, carrier: 'micro' as const, notes: [] as string[] }
    const blockPlan = composeWeek({ trainingDays: days, pillarLevels: { lower_body_plyometrics: 3 }, hasSpeedSession: false })
    const { workouts } = applyScalingLevers(placement, blockPlan)
    const STRENGTH = new Set(['lower_strength', 'upper_strength'])
    for (const w of workouts) {
      expect(w.blocks.some((b) => STRENGTH.has(b.block_type))).toBe(true)
    }
  })
})

describe('Fokus-Schutz im Sanity-Drop (QA 18.10.: Level-graduell, Kraft zuletzt)', () => {
  const mkPlacement = (minutes: number): any => ({
    days: [{ day_of_week: 1, session_type: 'training', minutes, dose: 'normal',
      carries_sprint_block: false, carries_conditioning_finisher: false }],
    notes: [], carrier: null,
  })
  const mkBlocks = (): any[] => [
    { block_type: 'warmup', order_index: 0 },
    { block_type: 'plyo', order_index: 1, variant: 'upper' },
    { block_type: 'lower_strength', order_index: 2, emphasis: 'heavy', patterns: [] },
    { block_type: 'upper_strength', order_index: 3, patterns: [] },
    { block_type: 'core', order_index: 4 },
    { block_type: 'accessory', order_index: 5 },
    { block_type: 'cooldown', order_index: 6 },
  ]

  it('Fokus-Conditioning (Level 3) fällt NACH Optional/Accessory/Core statt zuerst', () => {
    const placement = mkPlacement(20)
    const blocks: any[] = [...mkBlocks(), { block_type: 'conditioning', order_index: 7 }, { block_type: 'optional', order_index: 8 }]
    const { workouts } = applyScalingLevers(placement, new Map([[1, blocks]]), { conditioning: 3, upper_body_plyometrics: 2 })
    const dropped = workouts[0].dropped.map((d) => d.block_type)
    const idx = (t: string) => dropped.indexOf(t as any)
    // Statische Reihenfolge würde conditioning als ERSTES droppen — mit
    // Fokus-Level 3 muss es hinter optional, accessory und core fallen.
    expect(idx('conditioning')).toBeGreaterThan(idx('optional'))
    expect(idx('conditioning')).toBeGreaterThan(idx('accessory'))
    expect(idx('conditioning')).toBeGreaterThan(idx('core'))
  })

  it('ohne Fokus fällt Plyo wie bisher vor der Komplement-Kraft, Kraft bleibt am längsten', () => {
    const placement = mkPlacement(20)
    const { workouts } = applyScalingLevers(placement, new Map([[1, mkBlocks()]]), {})
    const dropped = workouts[0].dropped.map((d) => d.block_type)
    // Reihenfolge: Zusatz (accessory/core) vor plyo vor upper_strength
    const idx = (t: string) => dropped.indexOf(t as any)
    if (idx('plyo') !== -1 && idx('upper_strength') !== -1) expect(idx('plyo')).toBeLessThan(idx('upper_strength'))
    if (idx('core') !== -1 && idx('plyo') !== -1) expect(idx('core')).toBeLessThan(idx('plyo'))
  })

  // Umgeschrieben 23.12. (Spec 2026-12-23-time-drop-priority): früher „auch
  // Fokus-Plyo fällt VOR der Komplement-Kraft (Kraft ist Fundament)“ — die neue
  // Regel lässt die höher gewichtete Säule zuletzt fallen (Plyo 3 > Kraft ohne Level = 0).
  it('Fokus-Plyo 3 schlägt Kraft ohne Level', () => {
    const placement = mkPlacement(20)
    const { workouts } = applyScalingLevers(placement, new Map([[1, mkBlocks()]]), { upper_body_plyometrics: 3 })
    const dropped = workouts[0].dropped.map((d) => d.block_type)
    const idx = (t: string) => dropped.indexOf(t as any)
    expect(idx('upper_strength')).not.toBe(-1)
    if (idx('plyo') !== -1) expect(idx('upper_strength')).toBeLessThan(idx('plyo'))
  })
})

describe('composeWeek: Fokus-Min-1 verdrängt Core bei Mini-Budgets (QA 18.10.)', () => {
  const days = (minutes: number): any[] => [2, 4, 6].map((d) => ({
    day_of_week: d, session_type: 'training', minutes, dose: 'normal',
    carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: d === 2,
  }))

  it('bei 3×30 min bekommt eine Fokus-2-Säule trotzdem ihren Block', () => {
    const plan = composeWeek({ trainingDays: days(30), pillarLevels: { strength: 2, upper_body_plyometrics: 2, lower_body_plyometrics: 1 }, hasSpeedSession: false, loadProfile: 'medium' })
    const allBlocks = [...plan.values()].flat().map((b: any) => b.block_type)
    expect(allBlocks).toContain('plyo')
  })

  it('bei 3×60 min bleibt alles wie gehabt: Plyo UND volle Core-Abdeckung', () => {
    const plan = composeWeek({ trainingDays: days(60), pillarLevels: { strength: 2, upper_body_plyometrics: 2, lower_body_plyometrics: 1 }, hasSpeedSession: false, loadProfile: 'medium' })
    const allBlocks = [...plan.values()].flat().map((b: any) => b.block_type)
    expect(allBlocks.filter((b) => b === 'plyo').length).toBe(3)
    expect(allBlocks.filter((b) => b === 'core').length).toBe(3)
  })
})

describe('composeWeek: Fokus-Platzierung bevorzugt Tage mit Zeit-Spielraum (QA 18.10. Follow-up)', () => {
  const mixedDays = (): any[] => [
    { day_of_week: 2, session_type: 'training', minutes: 30, dose: 'normal', carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: true },
    { day_of_week: 4, session_type: 'training', minutes: 60, dose: 'normal', carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false },
    { day_of_week: 6, session_type: 'training', minutes: 60, dose: 'normal', carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false },
  ]

  it('Upper-Plyo meidet den 30-min-Tag, wenn 60-min-Tage Platz haben', () => {
    const plan = composeWeek({ trainingDays: mixedDays(), pillarLevels: { strength: 2, upper_body_plyometrics: 1 }, hasSpeedSession: false, loadProfile: 'medium' })
    const plyoDays = [...plan.entries()].filter(([, bs]) => bs.some((b: any) => b.block_type === 'plyo')).map(([d]) => d)
    expect(plyoDays.length).toBeGreaterThan(0)
    expect(plyoDays).not.toContain(2)
  })

  it('passt der Block nirgends, bleibt die fachliche Reihenfolge (kein Verschwinden)', () => {
    const tiny = mixedDays().map((d) => ({ ...d, minutes: 30 }))
    const plan = composeWeek({ trainingDays: tiny, pillarLevels: { strength: 2, upper_body_plyometrics: 2 }, hasSpeedSession: false, loadProfile: 'medium' })
    const allBlocks = [...plan.values()].flat().map((b: any) => b.block_type)
    expect(allBlocks).toContain('plyo')
  })
})

describe('buildWeekLayout → Spielfenster-Schutz (Verdrahtung, Spec 31.10.)', () => {
  // Dario-Konstellation (Survey-Befund): Tage 1/3/5, Spiel Tag 6 — vorher
  // landete Back Squat 5×3–5 heavy auf Tag 5, 24h vor dem Spiel.
  const darioInput = (): any => ({
    available_days: [1, 3, 5],
    weekly_schedule: schedule([
      { day_of_week: 2, type: 'team_training', intensity: 6 },
      { day_of_week: 4, type: 'team_training', intensity: 6 },
      { day_of_week: 6, type: 'game', intensity: 6 },
    ]),
    // medium: Workout-Cap 3 — alle drei Tage überleben die Allokation (bei
    // 'high' kappt allocateDays auf 2 und der Vorspieltag fällt schon dort).
    load_profile: 'medium', pillar_levels: {}, sprints_covered_by_club: false, session_minutes: 60,
  })

  it('kein heavy Lower-Block am Vorspieltag; beide schweren Lower-Reize bleiben', () => {
    const layout = buildWeekLayout(darioInput())
    const heavyLowerDays = layout.workouts
      .filter((w) => w.blocks.some((b) => b.block_type === 'lower_strength' && b.emphasis === 'heavy'))
      .map((w) => w.day_of_week)
    expect(heavyLowerDays).not.toContain(5)
    expect(heavyLowerDays.sort()).toEqual([1, 3])
  })

  it('Notes aus composeWeek landen in den Layout-Notes (48h-Flag)', () => {
    const layout = buildWeekLayout(darioInput())
    expect(layout.notes.some((n) => n.includes('48h'))).toBe(true)
  })

  it('sport_group_name steuert die Tabu-Regionen (combat_sports: Upper demotiert spielnah)', () => {
    const layout = buildWeekLayout({
      ...darioInput(), available_days: [1, 5], load_profile: 'medium',
      sport_group_name: 'combat_sports',
    })
    for (const w of layout.workouts) {
      if (w.day_of_week === 5) {
        expect(w.blocks.some((b) => (b.block_type === 'lower_strength' || b.block_type === 'upper_strength') && b.emphasis === 'heavy')).toBe(false)
      }
    }
  })
})

describe('Zeit-Kürzen nach Säulen-Level (23.12.)', () => {
  // Spec docs/superpowers/specs/2026-12-23-time-drop-priority-design.md — Blöcke
  // wie composeWeek sie baut (patterns + role), Tag 30 Min kompakt.
  const mkPlacement = (minutes: number, extra: Record<string, unknown> = {}): any => ({
    days: [{ day_of_week: 1, session_type: 'training', minutes, dose: 'normal',
      carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: true,
      suppress_micro_dose: false, ...extra }],
    notes: [], carrier: 'micro',
  })
  const P = (pattern: string, emphasis: 'heavy' | 'normal' = 'normal') => ({ pattern, emphasis })
  const warmup = { block_type: 'warmup', variant: null, emphasis: 'normal' }
  const cooldown = { block_type: 'cooldown', variant: null, emphasis: 'normal' }
  const plyo = { block_type: 'plyo', variant: 'maximal', emphasis: 'normal' }
  const lowerHeavy1 = { block_type: 'lower_strength', variant: null, emphasis: 'heavy', role: 'lead', patterns: [P('knee_dominant', 'heavy')] }
  const lowerHeavy2 = { block_type: 'lower_strength', variant: null, emphasis: 'heavy', role: 'lead', patterns: [P('knee_dominant', 'heavy'), P('hinge')] }
  const upperCompanion = { block_type: 'upper_strength', variant: null, emphasis: 'normal', role: 'companion', patterns: [P('push_vertical'), P('pull_horizontal')] }
  const run = (minutes: number, blocks: any[], levels: any, extra: Record<string, unknown> = {}) =>
    applyScalingLevers(mkPlacement(minutes, extra), new Map([[1, blocks.map((b) => ({ ...b }))]]), levels)
  const types = (w: any) => w.blocks.map((b: any) => b.block_type)
  const block = (w: any, t: string) => w.blocks.find((b: any) => b.block_type === t)

  it('Basketball: Plyo 3 / Kraft 2 → Plyo bleibt, Upper-Companion auf Pull gekürzt', () => {
    const { workouts, notes } = run(30, [warmup, lowerHeavy1, upperCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 3 })
    const w = workouts[0]
    expect(types(w)).toEqual(expect.arrayContaining(['plyo', 'lower_strength', 'upper_strength']))
    const upper = block(w, 'upper_strength')
    expect(upper.patterns).toHaveLength(1)
    expect(upper.patterns[0].pattern.startsWith('pull')).toBe(true)
    expect(w.dropped).toEqual([])
    expect(w.estimated_minutes).toBeLessThanOrEqual(30)
    expect(notes.some((n) => /auf 1 Muster gekürzt/.test(n))).toBe(true)
    expect(notes).toContain('Tag 1: upper_strength auf 1 Muster gekürzt (Zeit)')
  })

  it('Basketball mit heavy Lower-Lead 2 Muster → Plyo bleibt, lower_strength unverändert 2 Muster', () => {
    const { workouts } = run(30, [warmup, lowerHeavy2, upperCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 3 })
    const w = workouts[0]
    expect(types(w)).toContain('plyo')
    expect(block(w, 'lower_strength').patterns).toHaveLength(2)
    expect(w.dropped.map((d: any) => d.block_type)).not.toContain('plyo')
    expect(w.estimated_minutes).toBeLessThanOrEqual(30)
  })

  it('Gleichstand 2/2 → erst Upper auf Pull, Plyo bleibt wenn es passt', () => {
    const { workouts, notes } = run(30, [warmup, lowerHeavy1, upperCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 2 })
    const w = workouts[0]
    expect(types(w)).toContain('plyo')
    expect(block(w, 'upper_strength').patterns.map((p: any) => p.pattern)).toEqual(['pull_horizontal'])
    expect(w.dropped).toEqual([])
    expect(notes).toContain('Tag 1: upper_strength auf 1 Muster gekürzt (Zeit)')
  })

  it('Gleichstand 2/2, passt nach Schrumpfen nicht → Plyo fällt, Kraft bleibt', () => {
    const { workouts } = run(30, [warmup, lowerHeavy2, upperCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 2 })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'plyo', reason: 'time' }])
    expect(types(w)).toEqual(['warmup', 'lower_strength', 'upper_strength', 'cooldown'])
    expect(block(w, 'upper_strength').patterns.map((p: any) => p.pattern)).toEqual(['pull_horizontal'])
    expect(w.estimated_minutes).toBeLessThanOrEqual(30)
  })

  it('Kraft 3 / Plyo 2 → wie heute: Plyo fällt, Upper bleibt mit 2 Mustern', () => {
    const { workouts, notes } = run(30, [warmup, lowerHeavy1, upperCompanion, plyo, cooldown], { strength: 3, lower_body_plyometrics: 2 })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'plyo', reason: 'time' }])
    expect(block(w, 'upper_strength').patterns).toHaveLength(2)
    expect(notes.some((n) => /gekürzt/.test(n))).toBe(false)
  })

  it('Plyo 3 / Kraft 2, Schrumpfen reicht nicht → Companion fällt, Lead + Plyo bleiben', () => {
    // Säulen-Lead-Tag: Kraft-Lead normal mit 2 Mustern. Erst Companion, dann Lead
    // schrumpfen — reicht bei 25 Min nicht → Companion fällt, Lead (gekürzt) + Plyo bleiben.
    const lowerLeadNormal = { block_type: 'lower_strength', variant: null, emphasis: 'normal', role: 'lead', patterns: [P('knee_dominant'), P('hinge')] }
    const { workouts, notes } = run(25, [warmup, lowerLeadNormal, upperCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 3 })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'upper_strength', reason: 'time' }])
    expect(types(w)).toEqual(['warmup', 'lower_strength', 'plyo', 'cooldown'])
    expect(notes).toContain('Tag 1: upper_strength auf 1 Muster gekürzt (Zeit)')
    expect(notes).toContain('Tag 1: lower_strength auf 1 Muster gekürzt (Zeit)')
    expect(notes.indexOf('Tag 1: upper_strength auf 1 Muster gekürzt (Zeit)'))
      .toBeLessThan(notes.indexOf('Tag 1: lower_strength auf 1 Muster gekürzt (Zeit)'))
    expect(w.estimated_minutes).toBeLessThanOrEqual(25)
  })

  it('Fallback: nur heavy-Lead + Plyo, Budget weiter drüber → Plyo fällt, Note „Budget … nicht erreichbar“, terminiert', () => {
    const { workouts, notes } = run(20, [warmup, lowerHeavy1, plyo, cooldown], { strength: 2, lower_body_plyometrics: 3 }, { carries_sprint_block: true })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'plyo', reason: 'time' }])
    expect(types(w)).toEqual(['warmup', 'lower_strength', 'cooldown'])
    expect(notes.some((n) => /Budget 20 min nicht erreichbar/.test(n))).toBe(true)
  })

  it('Conditioning 1 fällt vor Kraft-Schrumpfen bei Plyo 3 / Kraft 2', () => {
    const conditioning = { block_type: 'conditioning', variant: null, emphasis: 'normal' }
    const { workouts, notes } = run(30, [warmup, lowerHeavy1, upperCompanion, plyo, conditioning, cooldown], { strength: 2, lower_body_plyometrics: 3, conditioning: 1 })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'conditioning', reason: 'time' }])
    expect(types(w)).toContain('plyo')
    expect(block(w, 'upper_strength').patterns).toHaveLength(1)
    // Conditioning-Drop kommt vor der Schrumpf-Note: erst nach dem Drop war noch zu viel.
    expect(notes).toContain('Tag 1: upper_strength auf 1 Muster gekürzt (Zeit)')
  })

  it('heavy-Block wird nie geschrumpft (heavy upper_strength [push,pull] als Lead)', () => {
    const upperHeavyLead = { block_type: 'upper_strength', variant: null, emphasis: 'heavy', role: 'lead', patterns: [P('push_vertical', 'heavy'), P('pull_horizontal')] }
    const lowerCompanion = { block_type: 'lower_strength', variant: null, emphasis: 'normal', role: 'companion', patterns: [P('hinge')] }
    const { workouts, notes } = run(30, [warmup, upperHeavyLead, lowerCompanion, plyo, cooldown], { strength: 2, lower_body_plyometrics: 3 })
    const w = workouts[0]
    expect(block(w, 'upper_strength').patterns).toHaveLength(2)
    expect(w.dropped).toEqual([{ block_type: 'lower_strength', reason: 'time' }])
    expect(types(w)).toContain('plyo')
    expect(notes.some((n) => /gekürzt/.test(n))).toBe(false)
  })

  it('ohne Nicht-Kraftblock: kein Schrumpfen, Begleit-Kraft fällt wie heute', () => {
    // Anti-Ziel: ohne Nicht-Kraft-X bleibt das Verhalten exakt wie heute.
    const lowerLeadNormal = { block_type: 'lower_strength', variant: null, emphasis: 'heavy', role: 'lead', patterns: [P('knee_dominant', 'heavy'), P('hinge')] }
    const { workouts, notes } = run(25, [warmup, lowerLeadNormal, upperCompanion, cooldown], { strength: 2, lower_body_plyometrics: 3 })
    const w = workouts[0]
    expect(w.dropped).toEqual([{ block_type: 'upper_strength', reason: 'time' }])
    expect(notes.some((n) => /gekürzt/.test(n))).toBe(false)
  })
})

describe('placeWeek plant genau die Tage aus planDays (Spec 2026-12-24, eine Quelle)', () => {
  const weeks = {
    empty: schedule([]),
    youth: schedule([
      { day_of_week: 1, type: 'team_training', intensity: 5 }, { day_of_week: 2, type: 'team_training', intensity: 9 },
      { day_of_week: 3, type: 'team_training', intensity: 7 }, { day_of_week: 5, type: 'team_training', intensity: 9 },
      { day_of_week: 6, type: 'game', intensity: 6 }, { day_of_week: 7, type: 'game', intensity: 6 },
    ]),
    sprint: schedule([
      { day_of_week: 2, type: 'team_training', intensity: 6 }, { day_of_week: 4, type: 'team_training', intensity: 6 },
      { day_of_week: 6, type: 'game', intensity: 6 }, { day_of_week: 7, type: 'game', intensity: 6 },
    ]),
  }
  const pillars: DayPillarLevels[] = [{}, { sprints: 2 }, { sprints: 3 }, { conditioning: 3 }, { conditioning: 2, mobility: 2 }]
  it('über alle 127 Tag-Kombinationen, 3 Wochen, 3 Belastungen, 5 Säulen-Sets', () => {
    let checked = 0
    for (const weekly_schedule of Object.values(weeks)) for (const load_profile of ['low', 'medium', 'high'] as const)
      for (const pillar_levels of pillars) for (let mask = 1; mask < 128; mask++) {
        const available_days = [1, 2, 3, 4, 5, 6, 7].filter((_, i) => mask & (1 << i))
        const input = { available_days, weekly_schedule, load_profile, pillar_levels, sprints_covered_by_club: false, session_minutes: 60 }
        const placed = placeWeek(input, allocateDays(input))
        const fromWorker = placed.days
          .filter((d) => d.session_type !== 'mobility')
          .map((d) => ({ day_of_week: d.day_of_week, kind: d.session_type === 'training' ? 'strength' : d.session_type }))
        expect(fromWorker).toEqual(planDays(input).used)
        checked++
      }
    expect(checked).toBe(3 * 3 * 5 * 127)
  })
})
