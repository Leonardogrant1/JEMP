import { describe, it, expect } from 'vitest'
import { capWarmupHolds, enforceCooldownOrder, mobilityMetaFor, placeWarmupStatics, type MobilityMeta } from '../frame-mobility'
import { exerciseMatchesBlock, legacyBlockAllows } from '../pool'
import { ex } from './fixtures'

const meta: MobilityMeta = {
  hip_cars: { type: 'dynamic', shoulder: false },
  shoulder_cars: { type: 'dynamic', shoulder: true },
  wall_slide: { type: 'dynamic', shoulder: true },
  worlds_greatest_stretch: { type: 'dynamic', shoulder: false },
  dead_hang: { type: 'static', shoulder: true },
  childs_pose: { type: 'static', shoulder: false },
  supine_twist: { type: 'static', shoulder: false },
  hip_90_90_stretch: { type: 'static', shoulder: false },
}
const row = (slug: string, seconds = 45) => ({
  exercise_slug: slug, order_index: 0, target_sets: 1, target_duration_seconds: seconds,
})
const blockOf = (type: string, slugs: string[]) => ({
  block_type: type, exercises: slugs.map((s, i) => ({ ...row(s), order_index: i })),
})
const slugs = (b: { exercises: Array<{ exercise_slug: string }> }) => b.exercises.map((e) => e.exercise_slug)

describe('legacyBlockAllows: Loaded Mobility nie in Warm-up oder Cooldown', () => {
  it('sperrt loaded auch ohne jede Freigabe (ohne Tag gilt sonst „überall erlaubt“)', () => {
    const loaded = ex({ slug: 'jefferson_curl', category_slug: 'mobility', mobility_type: 'loaded', legacy_block_slugs: null })
    expect(legacyBlockAllows(loaded, 'warmup')).toBe(false)
    expect(legacyBlockAllows(loaded, 'cooldown')).toBe(false)
  })
  it('sperrt loaded selbst bei falsch gesetzter Freigabe', () => {
    const loaded = ex({ slug: 'resisted_hip_cars', category_slug: 'mobility', mobility_type: 'loaded', legacy_block_slugs: ['warmup'] })
    expect(legacyBlockAllows(loaded, 'warmup')).toBe(false)
  })
  it('lässt dynamic und static nach Freigabe durch', () => {
    expect(legacyBlockAllows(ex({ mobility_type: 'dynamic', legacy_block_slugs: ['warmup'] }), 'warmup')).toBe(true)
    expect(legacyBlockAllows(ex({ mobility_type: 'static', legacy_block_slugs: ['cooldown'] }), 'warmup')).toBe(false)
  })
})

describe('enforceCooldownOrder: höchstens eine dynamische Übung, und die am Anfang', () => {
  const pool = ['childs_pose', 'supine_twist', 'hip_90_90_stretch', 'hip_cars', 'shoulder_cars']

  it('zieht die dynamische Übung an den Anfang', () => {
    const blocks = [blockOf('cooldown', ['childs_pose', 'hip_cars', 'supine_twist'])]
    enforceCooldownOrder(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'childs_pose', 'supine_twist'])
    expect(blocks[0].exercises.map((e) => e.order_index)).toEqual([0, 1, 2])
  })
  it('ersetzt weitere dynamische Übungen an ihrer Stelle durch statische aus dem Pool', () => {
    const blocks = [blockOf('cooldown', ['hip_cars', 'shoulder_cars', 'childs_pose'])]
    enforceCooldownOrder(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'supine_twist', 'childs_pose'])
  })
  it('streicht die überzählige dynamische Übung, wenn der Pool keine freie statische mehr hat', () => {
    const blocks = [blockOf('cooldown', ['hip_cars', 'shoulder_cars', 'childs_pose'])]
    enforceCooldownOrder(blocks, meta, ['childs_pose', 'hip_cars', 'shoulder_cars'])
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'childs_pose'])
  })
  it('lässt einen rein statischen Cooldown und andere Blöcke unverändert', () => {
    const blocks = [blockOf('warmup', ['hip_cars', 'shoulder_cars']), blockOf('cooldown', ['childs_pose', 'supine_twist'])]
    enforceCooldownOrder(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'shoulder_cars'])
    expect(slugs(blocks[1])).toEqual(['childs_pose', 'supine_twist'])
  })
  it('ohne Metadaten (Alt-Payload) passiert nichts', () => {
    const blocks = [blockOf('cooldown', ['hip_cars', 'shoulder_cars', 'childs_pose'])]
    enforceCooldownOrder(blocks, {}, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'shoulder_cars', 'childs_pose'])
  })
})

describe('placeWarmupStatics: dead_hang erst nach einer dynamischen Schulter-Übung', () => {
  const pool = ['hip_cars', 'shoulder_cars', 'wall_slide', 'dead_hang']

  it('bleibt stehen, wenn davor schon eine dynamische Schulter-Übung kommt', () => {
    const blocks = [blockOf('warmup', ['shoulder_cars', 'dead_hang', 'hip_cars'])]
    placeWarmupStatics(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['shoulder_cars', 'dead_hang', 'hip_cars'])
  })
  it('rückt hinter die erste dynamische Schulter-Übung, wenn es als Erstes steht', () => {
    const blocks = [blockOf('warmup', ['dead_hang', 'hip_cars', 'wall_slide'])]
    placeWarmupStatics(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'wall_slide', 'dead_hang'])
    expect(blocks[0].exercises.map((e) => e.order_index)).toEqual([0, 1, 2])
  })
  it('eine dynamische Übung ohne Schulter-Bezug davor reicht nicht', () => {
    const blocks = [blockOf('warmup', ['hip_cars', 'dead_hang', 'shoulder_cars'])]
    placeWarmupStatics(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['hip_cars', 'shoulder_cars', 'dead_hang'])
  })
  it('ohne Schulter-Übung im Warm-up wird es durch eine aus dem Pool ersetzt', () => {
    const blocks = [blockOf('warmup', ['dead_hang', 'hip_cars'])]
    placeWarmupStatics(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['shoulder_cars', 'hip_cars'])
  })
  it('ohne Schulter-Übung im Warm-up UND im Pool fällt es weg', () => {
    const blocks = [blockOf('warmup', ['dead_hang', 'hip_cars'])]
    placeWarmupStatics(blocks, meta, ['hip_cars', 'dead_hang'])
    expect(slugs(blocks[0])).toEqual(['hip_cars'])
  })
  it('fasst den Cooldown nicht an', () => {
    const blocks = [blockOf('cooldown', ['dead_hang', 'childs_pose'])]
    placeWarmupStatics(blocks, meta, pool)
    expect(slugs(blocks[0])).toEqual(['dead_hang', 'childs_pose'])
  })
})

describe('capWarmupHolds: Holds im Warm-up höchstens 30 s', () => {
  it('kappt Mobility-Holds über 30 s', () => {
    const blocks = [{ block_type: 'warmup', exercises: [row('dead_hang', 60), row('hip_cars', 25)] }]
    capWarmupHolds(blocks, meta)
    expect(blocks[0].exercises.map((e) => e.target_duration_seconds)).toEqual([30, 25])
  })
  it('lässt Cooldown-Holds und Übungen ohne Mobility-Art in Ruhe', () => {
    const blocks = [
      { block_type: 'warmup', exercises: [row('wall_drill_march', 40)] },
      { block_type: 'cooldown', exercises: [row('childs_pose', 60)] },
    ]
    capWarmupHolds(blocks, meta)
    expect(blocks[0].exercises[0].target_duration_seconds).toBe(40)
    expect(blocks[1].exercises[0].target_duration_seconds).toBe(60)
  })
})

describe('mobilityMetaFor', () => {
  it('nimmt nur Übungen mit Mobility-Art und erkennt den Schulter-Bezug über die Region', () => {
    const exercises = [
      ex({ slug: 'wall_slide', mobility_type: 'dynamic', body_region: 'upper_back' }),
      ex({ slug: 'hip_cars', mobility_type: 'dynamic', body_region: 'hip' }),
      ex({ slug: 'dowel_overhead_squat', mobility_type: 'dynamic', body_region: 'full_body', regions: [{ region: 'shoulder', role: 'secondary' }] }),
      ex({ slug: 'pogo_jump', body_region: 'ankle' }),
      ex({ slug: 'childs_pose', mobility_type: 'static', body_region: 'thoracic' }),
    ]
    expect(mobilityMetaFor(exercises, ['wall_slide', 'hip_cars', 'dowel_overhead_squat', 'pogo_jump'])).toEqual({
      wall_slide: { type: 'dynamic', shoulder: true },
      hip_cars: { type: 'dynamic', shoulder: false },
      dowel_overhead_squat: { type: 'dynamic', shoulder: true },
    })
  })
})

describe('Loaded Mobility ist keine Kraftübung', () => {
  const lower = { block_type: 'lower_strength', variant: null, emphasis: 'normal', patterns: [{ pattern: 'knee_dominant', emphasis: 'normal' }] } as any
  it('landet trotz Kraftmuster nicht im Kraftblock', () => {
    const loaded = ex({ slug: 'loaded_cossack_squat', category_slug: 'mobility', mobility_type: 'loaded', strength_pattern: 'knee_dominant' })
    expect(exerciseMatchesBlock(loaded, lower)).toBe(false)
  })
  it('eine echte Kraftübung mit demselben Muster bleibt drin', () => {
    expect(exerciseMatchesBlock(ex({ slug: 'back_squat', strength_pattern: 'knee_dominant' }), lower)).toBe(true)
  })
})
