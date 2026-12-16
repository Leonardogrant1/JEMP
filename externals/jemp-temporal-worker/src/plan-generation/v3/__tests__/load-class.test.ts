import { describe, it, expect } from 'vitest'
import { loadClassOf, LOAD_CLASS_BY_EQUIPMENT } from '../load-class'

describe('loadClassOf', () => {
  it('Maximum über das nutzbare Equipment', () => {
    expect(loadClassOf(['dumbbell', 'resistance_band'])).toBe(2)
    expect(loadClassOf(['dumbbell', 'barbell'])).toBe(3)
  })

  it('ohne Gerät bzw. nur Klasse-1-Geräte → 1', () => {
    expect(loadClassOf([])).toBe(1)
    expect(loadClassOf(['resistance_band', 'pull_up_bar'])).toBe(1)
  })

  it('Tabelle wie in den Global Constraints', () => {
    for (const s of ['barbell', 'trap_bar', 'machines', 'cable_machine', 'sled', 'squat_rack']) {
      expect(LOAD_CLASS_BY_EQUIPMENT[s]).toBe(3)
    }
    for (const s of ['dumbbell', 'kettlebell', 'landmine', 'plate', 'medicine_ball', 'weight_belt']) {
      expect(LOAD_CLASS_BY_EQUIPMENT[s]).toBe(2)
    }
    expect(Object.keys(LOAD_CLASS_BY_EQUIPMENT)).toHaveLength(12)
  })
})
