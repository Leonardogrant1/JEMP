import { describe, expect, it } from 'vitest'
import { DRILL_SECONDS, runCountTargets } from '../run-count'

describe('runCountTargets', () => {
  it('ohne Meter: unverändert (null)', () => {
    expect(runCountTargets('reps', null)).toBeNull()
    expect(runCountTargets('reps', 0)).toBeNull()
  })
  it('Lauf (Wdh.-Übung mit Metern): 1 Wdh. pro Satz, keine Meter', () => {
    expect(runCountTargets('reps', 20))
      .toEqual({ target_reps_min: 1, target_reps_max: 1, target_duration_seconds: null, target_distance_meters: null })
  })
  it('Zeit-Übung mit Metern: Sekunden statt Meter', () => {
    expect(runCountTargets('duration', 20))
      .toEqual({ target_reps_min: null, target_reps_max: null, target_duration_seconds: DRILL_SECONDS, target_distance_meters: null })
  })
})
