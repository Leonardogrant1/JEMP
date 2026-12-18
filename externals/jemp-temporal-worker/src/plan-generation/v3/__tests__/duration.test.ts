import { describe, it, expect } from 'vitest'
import { exerciseSeconds, sessionMinutes, type DurationRow } from '../duration'

const row = (over: Partial<DurationRow> = {}): DurationRow => ({
  exercise_slug: 'x', target_sets: 3, target_reps_min: 8, target_reps_max: 8,
  target_duration_seconds: -1, target_distance_meters: -1, target_rest_seconds: 60, ...over,
})
const meta = (over: { perSide?: string[]; footwork?: string[] } = {}) =>
  ({ perSideSlugs: new Set(over.perSide ?? []), footworkSlugs: new Set(over.footwork ?? []) })

describe('exerciseSeconds', () => {
  it('schwere Hauptübung: Wdh. × 4 s, Regel-Pause, 90 s Übergang', () => {
    // 4 × (4 × 4 s) + 3 × 180 + 90
    const r = row({ target_sets: 4, target_reps_min: 3, target_reps_max: 5, target_rest_seconds: 180, pattern_emphasis: 'heavy' })
    expect(exerciseSeconds(r, 'lower_strength', meta())).toBe(4 * 16 + 3 * 180 + 90)
  })

  it('normale Kraftübung 3 s/Wdh. + 60 s, Plyo 2 s + 45 s, Core 3 s + 30 s', () => {
    expect(exerciseSeconds(row({ pattern_emphasis: 'normal' }), 'upper_strength', meta())).toBe(3 * 24 + 2 * 60 + 60)
    expect(exerciseSeconds(row({ target_reps_min: 4, target_reps_max: 4, target_rest_seconds: 105 }), 'plyo', meta())).toBe(3 * 8 + 2 * 105 + 45)
    expect(exerciseSeconds(row({ target_reps_min: -1, target_reps_max: -1, target_duration_seconds: 30, target_rest_seconds: 50 }), 'core', meta())).toBe(3 * 30 + 2 * 50 + 30)
  })

  it('pro Seite: Arbeit × 2', () => {
    expect(exerciseSeconds(row({ exercise_slug: 'split' }), 'accessory', meta({ perSide: ['split'] }))).toBe(3 * 48 + 2 * 60 + 30)
  })

  it('Warm-up ohne Pause, 15 s Übergang; Leiter 20 s je Länge', () => {
    expect(exerciseSeconds(row({ target_sets: 1, target_rest_seconds: 30 }), 'warmup', meta())).toBe(24 + 15)
    const ladder = row({ exercise_slug: 'ickey', target_sets: 1, target_reps_min: 2, target_reps_max: 2, target_rest_seconds: 0 })
    expect(exerciseSeconds(ladder, 'warmup', meta({ footwork: ['ickey'] }))).toBe(40 + 15)
  })

  it('Sprint über die Strecke (5 m/s)', () => {
    const r = row({ target_sets: 4, target_reps_min: -1, target_reps_max: -1, target_distance_meters: 20, target_rest_seconds: 150 })
    expect(exerciseSeconds(r, 'sprint', meta())).toBe(4 * 4 + 3 * 150 + 45)
  })
})

describe('sessionMinutes', () => {
  it('summiert die Übungen; Kondition Runden × (Arbeit + Pause) je Station', () => {
    const interval = row({ target_sets: 1, target_reps_min: -1, target_reps_max: -1, target_duration_seconds: 30, target_rest_seconds: 30, target_rounds: 5 })
    const blocks = [
      { block_type: 'warmup', exercises: [row({ target_sets: 1 })] },
      { block_type: 'conditioning', exercises: [interval, interval, interval] },
      { block_type: 'core', exercises: [row({ target_rest_seconds: 50 })] },
    ]
    expect(sessionMinutes(blocks, meta())).toBe(Math.round((39 + 3 * (5 * 60 + 30) + (72 + 100 + 30)) / 60))
  })

  it('Mobility-Session: Pausen zählen, 15 s Übergang', () => {
    expect(exerciseSeconds(row({ target_sets: 2, target_rest_seconds: 30 }), 'mobility', meta())).toBe(2 * 24 + 30 + 15)
  })
})
