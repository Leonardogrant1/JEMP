import { describe, expect, it } from 'vitest'
import { isLoadable, LOAD_EQUIPMENT_SLUGS } from '../pool'
import { enforceBodyweightLoads, flagAmrapExercises } from '../run-session-v2'

const mk = (over: Partial<any>): any => ({
  exercise_slug: 'x', target_reps_min: 8, target_reps_max: 12,
  target_duration_seconds: 0, target_load_type: 'rpe', target_load_value: 6,
  ...over,
})

describe('isLoadable', () => {
  it('ohne Equipment gibt es nichts zu beladen', () => {
    expect(isLoadable([])).toBe(false)
  })
  it('Hilfsgerät ohne Last (Ab Wheel, Klimmzugstange, Box) ist nicht beladbar', () => {
    expect(isLoadable(['ab_wheel'])).toBe(false)
    expect(isLoadable(['pull_up_bar'])).toBe(false)
    expect(isLoadable(['plyo_box', 'bench'])).toBe(false)
  })
  it('ein Last-Gerät macht die Übung beladbar', () => {
    expect(isLoadable(['pull_up_bar', 'weight_belt'])).toBe(true)
    expect(isLoadable(['bench', 'dumbbell'])).toBe(true)
  })
  it('kennt die Last-Geräte des Katalogs', () => {
    expect([...LOAD_EQUIPMENT_SLUGS].sort()).toEqual([
      'barbell', 'cable_machine', 'dumbbell', 'kettlebell', 'landmine', 'long_band', 'machines',
      'medicine_ball', 'mini_band', 'plate', 'sled', 'trap_bar', 'weight_belt',
    ])
  })
})

describe('enforceBodyweightLoads (Befund 01.12.: Ab Wheel Rollout fragte nach Gewicht)', () => {
  it('setzt nicht beladbare Übungen auf bodyweight — egal was das LLM wählte', () => {
    const blocks = [{ block_type: 'core', exercises: [
      mk({ exercise_slug: 'ab_wheel_rollout' }),
      mk({ exercise_slug: 'pull_up', target_load_type: 'kg', target_load_value: 20 }),
    ] }]
    enforceBodyweightLoads(blocks, new Set(['ab_wheel_rollout', 'pull_up']))
    expect(blocks[0].exercises[0]).toMatchObject({ target_load_type: 'bodyweight', target_load_value: -1 })
    expect(blocks[0].exercises[1]).toMatchObject({ target_load_type: 'bodyweight', target_load_value: -1 })
  })
  it('lässt beladbare Übungen in Ruhe', () => {
    const blocks = [{ block_type: 'lower_strength', exercises: [mk({ exercise_slug: 'back_squat', target_load_value: 8 })] }]
    enforceBodyweightLoads(blocks, new Set(['ab_wheel_rollout']))
    expect(blocks[0].exercises[0]).toMatchObject({ target_load_type: 'rpe', target_load_value: 8 })
  })
  it('danach greift die AMRAP-Regel für Bodyweight-Wdh. im Core', () => {
    const blocks = [{ block_type: 'core', exercises: [mk({ exercise_slug: 'ab_wheel_rollout' })] }]
    enforceBodyweightLoads(blocks, new Set(['ab_wheel_rollout']))
    flagAmrapExercises(blocks)
    expect((blocks[0].exercises[0] as any).is_amrap).toBe(true)
  })
})
