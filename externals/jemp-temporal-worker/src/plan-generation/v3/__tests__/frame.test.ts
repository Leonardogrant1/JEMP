import { describe, it, expect } from 'vitest'
import { buildFrame } from '../frame'
import type { FinalWorkout, PlacedDay, PlannedWorkoutBlock } from '../../week-layout'
import type { Selection, V3Exercise, WeekBlock } from '../types'
import { exerciseFamily } from '../../v2/week-variation'
import { ex } from './helpers'

const block = (block_type: string, variant: string | null = null): PlannedWorkoutBlock =>
  ({ block_type, variant } as unknown as PlannedWorkoutBlock)

const workout = (dow: number, blocks: PlannedWorkoutBlock[]): FinalWorkout =>
  ({ day_of_week: dow, blocks, dropped: [], estimated_minutes: 60 })

const day = (dow: number, over: Partial<PlacedDay> = {}): PlacedDay => ({
  day_of_week: dow, session_type: 'workout' as PlacedDay['session_type'], minutes: 60, dose: 'normal',
  carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false,
  suppress_micro_dose: false, ...over,
})

const lowerDay = [block('warmup'), block('lower_strength'), block('cooldown')]
const upperDay = [block('warmup'), block('upper_strength'), block('cooldown')]

const region = (r: string) => [{ region: r, role: 'primary' }]
const mob = (slug: string, r: string, over: Partial<V3Exercise> = {}) =>
  ex({ slug, category_slug: 'mobility', roles: ['warmup_mobility'], regions: region(r), ...over })
const akt = (slug: string, r: string) => ex({ slug, roles: ['aktivierung'], regions: region(r) })
// Mini-Dosis-Fixtures erfüllen isCnsMicroDoseExercise (explosive Plyo bzw. warm-up-getaggter COD-Drill, Int ≤ 4).
const mini = (slug: string, category_slug = 'lower_body_plyometrics') =>
  ex({ slug, category_slug, roles: ['mini_dosis'], intensity_score: 4, is_explosive: true, legacy_block_slugs: ['warmup'] })
const cool = (slug: string, r: string, mobility_type: string = 'static') =>
  ex({ slug, category_slug: 'mobility', roles: ['cooldown'], regions: region(r), mobility_type })

const lowerPool: V3Exercise[] = [
  mob('hip_circle', 'hip'), mob('ankle_rock', 'ankle'), mob('leg_swing', 'hamstring'),
  mob('worlds_greatest', 'hip'), mob('deep_squat_hold', 'quad'), mob('calf_rock', 'calf'),
  mob('arm_circle', 'shoulder'), mob('thoracic_rotation', 'thoracic'), mob('wall_slide', 'shoulder'),
  mob('cat_cow', 'thoracic'),
  akt('glute_bridge', 'glute'), akt('monster_walk', 'hip'), akt('clamshell', 'hip'),
  akt('band_pull_apart', 'upper_back'), akt('scap_pushup', 'shoulder'), akt('face_pull_light', 'upper_back'),
  mini('pogo_jump'), mini('snap_down'), mini('carioca', 'cod'),
  cool('pigeon', 'hip'), cool('hamstring_stretch', 'hamstring'), cool('couch_stretch', 'quad'),
  cool('calf_stretch', 'calf'), cool('leg_swing_cool', 'hip', 'dynamic'), cool('hip_flow', 'hip', 'dynamic'),
  cool('chest_stretch', 'chest'), cool('lat_stretch', 'upper_back'),
]

const base = {
  pool: lowerPool,
  usedInA: new Set<string>(),
  seed: { userId: 'user-1', planCount: 1 },
  codNarrow: false,
}

const run = (dow: number, blocks: PlannedWorkoutBlock[], weekBlock: WeekBlock = 'A', over: Partial<Parameters<typeof buildFrame>[0]> = {}) =>
  buildFrame({ ...base, workout: workout(dow, blocks), day: day(dow), weekBlock, ...over })

const roleOf = (s: Selection) => s.slot.role
const slugs = (sel: Selection[]) => sel.map((s) => s.exercise?.slug)

describe('buildFrame', () => {
  it('Warm-up-Reihenfolge Mobility → Aktivierung → Mini-Dosis, Slot-Schlüssel je Position', () => {
    const { warmup } = run(1, lowerDay)
    expect(warmup.map(roleOf)).toEqual(['warmup_mobility', 'warmup_mobility', 'warmup_mobility', 'aktivierung', 'mini_dosis'])
    expect(warmup.map((s) => s.slot.key)).toEqual(['A:1:warmup:0', 'A:1:warmup:1', 'A:1:warmup:2', 'A:1:warmup:3', 'A:1:warmup:4'])
    expect(new Set(slugs(warmup)).size).toBe(5)
    for (const s of warmup) expect(s.slot.blockType).toBe('warmup')
  })

  it('Mobility passend zu den Prep-Regionen', () => {
    const { warmup } = run(1, lowerDay)
    const lowerRegions = new Set(['hip', 'glute', 'hamstring', 'quad', 'groin', 'ankle', 'calf'])
    for (const s of warmup.filter((w) => roleOf(w) === 'warmup_mobility')) {
      expect(lowerRegions.has(s.exercise!.regions![0].region)).toBe(true)
    }
  })

  it('unter 2 Treffern bei den Prep-Regionen gilt der volle warmup_mobility-Pool', () => {
    const pool = [mob('arm_circle', 'shoulder'), mob('cat_cow', 'thoracic'), mob('hip_circle', 'hip'), ...lowerPool.filter((e) => !e.roles.includes('warmup_mobility'))]
    const { warmup } = run(1, lowerDay, 'A', { pool })
    expect(warmup.filter((w) => roleOf(w) === 'warmup_mobility')).toHaveLength(3)
  })

  it('Oberkörper-Tag: keine Mini-Dosis, Aktivierung an Schulter/oberem Rücken', () => {
    const { warmup } = run(2, upperDay)
    expect(warmup.map(roleOf)).not.toContain('mini_dosis')
    const activation = warmup.find((w) => roleOf(w) === 'aktivierung')!
    expect(['shoulder', 'upper_back']).toContain(activation.exercise!.regions![0].region)
  })

  it('Unterkörper-Tag: Aktivierung an Hüfte/Gesäß', () => {
    for (let p = 0; p < 6; p++) {
      const { warmup } = run(1, lowerDay, 'A', { seed: { userId: 'u', planCount: p } })
      const activation = warmup.find((w) => roleOf(w) === 'aktivierung')!
      expect(['hip', 'glute']).toContain(activation.exercise!.regions![0].region)
    }
  })

  it('keine Mini-Dosis, wenn der Tag sie unterdrückt', () => {
    const { warmup } = buildFrame({ ...base, workout: workout(1, lowerDay), day: day(1, { suppress_micro_dose: true }), weekBlock: 'A' })
    expect(warmup.map(roleOf)).not.toContain('mini_dosis')
  })

  it('codNarrow: Mini-Dosis nur aus Kategorie cod, falls vorhanden', () => {
    for (let p = 0; p < 6; p++) {
      const { warmup } = run(1, lowerDay, 'A', { codNarrow: true, seed: { userId: 'u', planCount: p } })
      expect(warmup.find((w) => roleOf(w) === 'mini_dosis')!.exercise!.slug).toBe('carioca')
    }
    const noCod = lowerPool.filter((e) => e.slug !== 'carioca')
    const { warmup } = run(1, lowerDay, 'A', { codNarrow: true, pool: noCod })
    expect(warmup.find((w) => roleOf(w) === 'mini_dosis')!.exercise).not.toBeNull()
  })

  it('Gym-Tag: Lauf-/Bahn-Drills nie im Warm-up, obwohl die Rolle passt', () => {
    const lane = [
      mob('easy_jog', 'full_body', { category_slug: 'sprints' }), mob('build_up_run', 'full_body', { category_slug: 'sprints' }),
      mob('a_skip_drill', 'hip', { category_slug: 'sprints' }), mob('b_skip_drill', 'hip', { category_slug: 'sprints' }),
      ex({ slug: 'a_skip_mini', roles: ['mini_dosis'] }),
    ]
    const laneOnly = new Set(['easy_jog', 'build_up_run', 'a_skip_drill', 'b_skip_drill'])
    for (let p = 0; p < 10; p++) {
      // Nur Bahn-Drills + 1 Hüft-Mobility: ohne Regel stünden sie sicher drin.
      const pool = [...lane, mob('hip_circle', 'hip'), ...lowerPool.filter((e) => !e.roles.includes('warmup_mobility'))]
      const { warmup } = run(1, lowerDay, 'A', { pool, seed: { userId: 'u', planCount: p } })
      for (const s of warmup) expect(laneOnly.has(s.exercise?.slug ?? '')).toBe(false)
    }
  })

  it('Gym-Tag: sprint_in_place (Int 5) nie im Warm-up, stationäre Drills bis Int 4 schon', () => {
    const sprints = { category_slug: 'sprints' }
    const pool = [
      mob('sprint_in_place', 'full_body', { ...sprints, intensity_score: 5 }),
      mob('wall_drill_march', 'hip', { ...sprints, intensity_score: 3 }),
      mob('hip_circle', 'hip', { intensity_score: 1 }),
      ex({ slug: 'sprint_in_place_dose', category_slug: 'sprints', roles: ['mini_dosis'], intensity_score: 5 }),
      ...lowerPool.filter((e) => !e.roles.includes('warmup_mobility') && !e.roles.includes('mini_dosis')),
    ]
    for (let p = 0; p < 10; p++) {
      const { warmup } = run(1, lowerDay, 'A', { pool, seed: { userId: 'u', planCount: p } })
      expect(slugs(warmup)).not.toContain('sprint_in_place')
      expect(slugs(warmup)).not.toContain('sprint_in_place_dose')
      expect(slugs(warmup)).toContain('wall_drill_march')
    }
  })

  it('Übung mit warmup_mobility und cooldown steht nie in Warm-up und Cool-down', () => {
    const both = ex({ slug: 'worlds_greatest_stretch', category_slug: 'mobility', roles: ['warmup_mobility', 'cooldown'], regions: region('hip'), mobility_type: 'static' })
    const pool = [
      both, mob('hip_circle', 'hip'),
      cool('pigeon', 'hip'), cool('hamstring_stretch', 'hamstring'),
      ...lowerPool.filter((e) => !e.roles.includes('warmup_mobility') && !e.roles.includes('cooldown')),
    ]
    for (let p = 0; p < 10; p++) {
      const { warmup, cooldown } = run(1, lowerDay, 'A', { pool, seed: { userId: 'u', planCount: p } })
      const all = [...slugs(warmup), ...slugs(cooldown)]
      expect(new Set(all).size).toBe(all.length)
    }
  })

  it('Tag ohne Kraftblock (Plyo, Conditioning): keine Aktivierung', () => {
    for (const blocks of [[block('warmup'), block('plyo', 'lower'), block('cooldown')], [block('warmup'), block('conditioning'), block('cooldown')]]) {
      const { warmup } = run(3, blocks)
      expect(warmup.map(roleOf)).not.toContain('aktivierung')
    }
  })

  it('Mischtag Unter- + Oberkörper-Kraft: Hüft-Aktivierung (Unterkörper geht vor)', () => {
    const mixed = [block('warmup'), block('lower_strength'), block('upper_strength'), block('cooldown')]
    for (let p = 0; p < 6; p++) {
      const { warmup } = run(5, mixed, 'A', { seed: { userId: 'u', planCount: p } })
      const activation = warmup.find((w) => roleOf(w) === 'aktivierung')!
      expect(['hip', 'glute']).toContain(activation.exercise!.regions![0].region)
    }
  })

  it('Cool-down: höchstens 1 dynamische Übung, und sie steht vorn', () => {
    for (let p = 0; p < 12; p++) {
      const pool = [...lowerPool, cool('hip_flow_2', 'hamstring', 'dynamic'), cool('leg_swing_cool_2', 'calf', 'dynamic')]
      const { cooldown } = run(1, lowerDay, 'A', { pool, seed: { userId: `u${p}`, planCount: p } })
      expect(cooldown).toHaveLength(3)
      const dyn = cooldown.map((s) => s.exercise!.mobility_type === 'dynamic')
      expect(dyn.filter(Boolean).length).toBeLessThanOrEqual(1)
      if (dyn.includes(true)) expect(dyn[0]).toBe(true)
      expect(cooldown.map((s) => s.slot.key)).toEqual(['A:1:cooldown:0', 'A:1:cooldown:1', 'A:1:cooldown:2'])
      for (const s of cooldown) expect(s.slot.role).toBe('cooldown')
    }
  })

  it('A und B unterscheiden sich bei großem Pool', () => {
    const a = run(1, lowerDay, 'A')
    const families = new Set([...a.warmup, ...a.cooldown].map((s) => exerciseFamily(s.exercise!.slug)))
    const b = run(1, lowerDay, 'B', { usedInA: families })
    expect(slugs(b.warmup)).not.toEqual(slugs(a.warmup))
    expect(slugs(b.cooldown)).not.toEqual(slugs(a.cooldown))
    expect(b.warmup[0].slot.key).toBe('B:1:warmup:0')
    expect(b.warmup[0].reason).toContain('neu im Block B')
  })

  it('kompakt: 2 Mobility + Aktivierung (+ Mini-Dosis), Cool-down 2', () => {
    const lower = buildFrame({ ...base, workout: workout(1, lowerDay), day: day(1, { minutes: 45 }), weekBlock: 'A' })
    expect(lower.warmup.map(roleOf)).toEqual(['warmup_mobility', 'warmup_mobility', 'aktivierung', 'mini_dosis'])
    expect(lower.cooldown).toHaveLength(2)
    const upper = buildFrame({ ...base, workout: workout(2, upperDay), day: day(2, { minutes: 40 }), weekBlock: 'A' })
    expect(upper.warmup.map(roleOf)).toEqual(['warmup_mobility', 'warmup_mobility', 'aktivierung'])
    expect(upper.cooldown).toHaveLength(2)
  })
})
