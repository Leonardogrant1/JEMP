import { describe, it, expect } from 'vitest'
import type { WeekLayout } from '../../week-layout'
import type { PlannedSessionLike } from '../../v2/build-speed-session'
import { buildPrebuiltForBlock, codDoseV3, conditioningWeightsFromPriorities, deloadPrebuilt, prebuiltKeysByDay, scoreOrder, speedLadderSlugs, withLadderWarmup } from '../prebuilt'
import { ex } from './helpers'

const day = (over: Partial<any> = {}): any => ({
  day_of_week: 1, session_type: 'speed', minutes: 40, dose: 'normal',
  carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false, suppress_micro_dose: false, ...over,
})

const layoutOf = (days: any[]): WeekLayout => ({
  placement: { days, carrier: 'standalone', notes: [] }, workouts: [], carrier: 'standalone', notes: [],
})

const baseInput = (layout: WeekLayout, over: Partial<Parameters<typeof buildPrebuiltForBlock>[0]> = {}) => ({
  layout,
  weekBlock: 'A' as const,
  speedExercises: [],
  exercisesForDay: () => [],
  frameExtrasForDay: () => [],
  weightedSlugs: new Set<string>(),
  levels: { sprints: 2, cod: 0 },
  allowMaxVelocity: true,
  environmentId: undefined,
  sportGroup: undefined,
  runAnchorForDay: () => null,
  sprintTypeByDay: new Map<number, string>(),
  formatByDay: new Map(),
  seed: { userId: 'u1', planCount: 0 },
  ...over,
})

describe('scoreOrder', () => {
  it('Sport-Präferenz vorn, sonst Gleichstand über seedRank — deterministisch', () => {
    const pool = ['a', 'b', 'c', 'd', 'e'].map((slug) => ex({ slug }))
    const order = scoreOrder({ userId: 'u1', planCount: 0, slotKey: 'A:2:conditioning' })
    const first = order([...pool]).map((e) => e.slug)
    expect(order([...pool].reverse()).map((e) => e.slug)).toEqual(first)
    const withPref = order([...pool, ex({ slug: 'z', preferred: true })])
    expect(withPref[0].slug).toBe('z')
  })
})

describe('buildPrebuiltForBlock', () => {
  it('Kampfsport-Gruppe, sprint_type resisted → der Hauptsprint ist resisted', () => {
    const speed = [
      ex({ slug: 'hill_sprint', sprint_type: 'acceleration', category_slug: 'sprints' }),
      ex({ slug: 'sprint_10m', sprint_type: 'acceleration', category_slug: 'sprints' }),
      ex({ slug: 'sled_sprint', sprint_type: 'resisted', category_slug: 'sprints' }),
      ex({ slug: 'flying_20', sprint_type: 'max_velocity', category_slug: 'sprints' }),
    ]
    const r = buildPrebuiltForBlock(baseInput(layoutOf([day({ day_of_week: 2 })]), {
      speedExercises: speed, sportGroup: 'combat_sports',
      sprintTypeByDay: new Map([[2, 'resisted']]),
    }))
    const sprint = r.sessions[0].blocks.find((b) => b.block_type === 'sprint')!
    expect(sprint.exercises[0].exercise_slug).toBe('sled_sprint')
    expect(sprint.exercises[0].target_distance_meters).toBe(20)
  })

  it('A und B wählen bei großem Pool unterschiedliche Konditions-Übungen', () => {
    const pool = Array.from({ length: 20 }, (_, i) => ex({
      slug: `cond_${String(i).padStart(2, '0')}`, category_slug: 'conditioning',
      measurement_type: 'duration', intensity_score: 5,
    }))
    const layout = layoutOf([day({ day_of_week: 3, session_type: 'conditioning' })])
    const picks = (weekBlock: 'A' | 'B') => {
      const r = buildPrebuiltForBlock(baseInput(layout, {
        weekBlock, exercisesForDay: () => pool, formatByDay: new Map([[3, 'intensive' as const]]),
      }))
      return r.sessions[0].blocks.find((b) => b.block_type === 'conditioning')!.exercises.map((e) => e.exercise_slug)
    }
    const a = picks('A')
    const b = picks('B')
    expect(a.length).toBeGreaterThanOrEqual(3)
    expect(new Set(a)).not.toEqual(new Set(b))
  })

  it('Notiz, wenn der Sprint-Typ des Tages keine Kandidaten hat', () => {
    const speed = [ex({ slug: 'sprint_10m', sprint_type: 'acceleration', category_slug: 'sprints' })]
    const r = buildPrebuiltForBlock(baseInput(layoutOf([day({ day_of_week: 2 })]), {
      speedExercises: speed, sprintTypeByDay: new Map([[2, 'resisted']]),
    }))
    expect(r.sessions[0].blocks.find((b) => b.block_type === 'sprint')!.exercises[0].exercise_slug).toBe('sprint_10m')
    expect(r.notes.some((n) => n.includes('resisted'))).toBe(true)
  })
})

describe('prebuiltKeysByDay', () => {
  it('Kontingent über die Speed-Tage aus A und B (resisted 3, acceleration 1)', () => {
    const layout = layoutOf([day({ day_of_week: 2 }), day({ day_of_week: 5 })])
    const r = prebuiltKeysByDay(layout, 'speed', { acceleration: 1, max_velocity: 0, resisted: 3 })
    const all = [...r.A.values(), ...r.B.values()]
    expect(all.length).toBe(4)
    expect(all.filter((k) => k === 'resisted').length).toBe(3)
    expect(all.filter((k) => k === 'acceleration').length).toBe(1)
  })
})

describe('conditioningWeightsFromPriorities', () => {
  it('Gewicht × 10, fehlende Schlüssel 0', () => {
    expect(conditioningWeightsFromPriorities({ extensive: 1, rounds: 3 })).toEqual({ extensive: 10, intensive: 0, rounds: 30 })
  })
})

describe('deloadPrebuilt', () => {
  const row = (slug: string, sets: number) => ({
    exercise_slug: slug, order_index: 0, notes: '', target_sets: sets, target_reps_min: -1, target_reps_max: -1,
    target_duration_seconds: -1, target_distance_meters: 20, target_rest_seconds: 120,
    target_load_type: 'bodyweight' as const, target_load_value: -1,
  })
  const session: PlannedSessionLike = {
    name: 'Sprint-Einheit', mode_slug: 'full', estimated_duration_minutes: 40, day_of_week: 2, order_index: 0,
    session_type: 'speed', description: '', pause_between_sets: 120,
    blocks: [
      { block_type: 'warmup', order_index: 0, focused_category_slug: 'mobility', exercises: [row('build_up_run', 3)] },
      { block_type: 'sprint', order_index: 1, focused_category_slug: 'sprints', exercises: [row('sprint_10m', 7)] },
      { block_type: 'cod', order_index: 2, focused_category_slug: 'cod', exercises: [row('t_drill', 3), row('agility_505', 1)] },
      { block_type: 'cooldown', order_index: 3, focused_category_slug: 'mobility', exercises: [row('hip_flexor_stretch', 2)] },
    ],
  }

  it('Sätze halbiert (7 → 4, 3 → 2, 1 → 1), Warm-up und Cool-down unverändert, Eingabe unverändert', () => {
    const before = JSON.stringify(session)
    const d = deloadPrebuilt(session)
    const sets = (bt: string) => d.blocks.find((b) => b.block_type === bt)!.exercises.map((e) => e.target_sets)
    expect(sets('sprint')).toEqual([4])
    expect(sets('cod')).toEqual([2, 1])
    expect(sets('warmup')).toEqual([3])
    expect(sets('cooldown')).toEqual([2])
    expect(d.blocks.find((b) => b.block_type === 'sprint')!.exercises[0].target_distance_meters).toBe(20)
    expect(JSON.stringify(session)).toBe(before)
  })

  it('COD-Durchgänge bleiben im Deload gerade: 6 → 3 → 2, 4 → 2', () => {
    const cod: PlannedSessionLike = {
      ...session,
      blocks: [{ block_type: 'cod', order_index: 2, focused_category_slug: 'cod', exercises: [row('t_drill', 6), row('pro_agility_shuttle', 4)] }],
    }
    expect(deloadPrebuilt(cod).blocks[0].exercises.map((e) => e.target_sets)).toEqual([2, 2])
  })

  it('Konditions-Runden halbiert 6 → 3, 3 → 2, 1 → 1; Sekunden/Pausen bleiben, Warm-up unverändert', () => {
    const rounds = (slug: string, r: number) => ({ ...row(slug, 1), target_duration_seconds: 30, target_rest_seconds: 30, target_rounds: r })
    const cond: PlannedSessionLike = {
      ...session, session_type: 'conditioning',
      blocks: [
        { block_type: 'warmup', order_index: 0, focused_category_slug: 'mobility', exercises: [rounds('jog', 3)] },
        { block_type: 'conditioning', order_index: 1, focused_category_slug: 'conditioning', exercises: [rounds('a', 6), rounds('b', 3), rounds('c', 1)] },
      ],
    }
    const d = deloadPrebuilt(cond)
    const main = d.blocks[1].exercises
    expect(main.map((e) => e.target_rounds)).toEqual([3, 2, 1])
    expect(main.map((e) => e.target_sets)).toEqual([1, 1, 1])
    expect(main.every((e) => e.target_duration_seconds === 30 && e.target_rest_seconds === 30)).toBe(true)
    expect(d.blocks[0].exercises[0].target_rounds).toBe(3)
    expect(cond.blocks[1].exercises[0].target_rounds).toBe(6)
  })
})

describe('codDoseV3', () => {
  it('4–6 Durchgänge je Drill (gerade, beide Startrichtungen gleich oft), 6 nur bei COD 3, Pause 90 s', () => {
    expect(codDoseV3(3, false)).toEqual({ sets: 6, restSeconds: 90 })
    expect(codDoseV3(2, false)).toEqual({ sets: 4, restSeconds: 90 })
    expect(codDoseV3(3, true)).toEqual({ sets: 4, restSeconds: 90 })
  })
})

describe('Leiter-Drills der Sprint-Einheit vorab (Wochensperre, 18.12.)', () => {
  it('speedLadderSlugs nimmt dieselben Drills wie withLadderWarmup', () => {
    const drill = (slug: string, dir: string) => ex({ slug, category_slug: 'cod', roles: ['mini_dosis', 'plyo'], plyo_slot: 'footwork', plyo_direction: dir, intensity_score: 5 })
    const pool = [drill('agility_ladder_ickey_shuffle', 'lateral'), drill('ladder_in_out', 'lateral'), drill('ladder_one_in', 'horizontal')]
    const layout = { placement: { days: [{ day_of_week: 2, session_type: 'speed' }, { day_of_week: 4, session_type: 'training' }] } } as unknown as WeekLayout
    const seed = { userId: 'u1', planCount: 3 }
    const session = { blocks: [{ block_type: 'warmup', exercises: [] }] } as unknown as PlannedSessionLike
    const withLadder = withLadderWarmup(session, pool, scoreOrder({ ...seed, slotKey: 'B:2:speed' }))
    expect(speedLadderSlugs(layout, 'B', pool, seed)).toEqual(new Set(withLadder.blocks[0].exercises.map((e) => e.exercise_slug)))
  })
})

