import { describe, expect, it } from 'vitest'
import { defaultEnvironmentId, environmentForDay } from '../day-environment'
import type { ExerciseFilterMaps } from '../v2/exercise-filter'

const slugs = new Map([['eq_barbell', 'barbell'], ['eq_db', 'dumbbell'], ['eq_band', 'resistance_band']])
const row = (id: string) => ({ id, min_level: 1, max_level: 100, categories: null })

function maps(over: Partial<ExerciseFilterMaps> = {}): ExerciseFilterMaps {
  return {
    envByExercise: new Map([['squat', new Set(['gym'])], ['band_row', new Set(['home'])], ['plank', new Set(['gym', 'home'])]]),
    equipByExercise: new Map(), equipGroupsByExercise: new Map(), alwaysAvailableEquip: new Set(),
    userEnvs: new Set(['home', 'gym']),
    userEquip: new Set(['eq_barbell', 'eq_db', 'eq_band']),
    equipmentEnvs: new Map([['eq_barbell', new Set(['gym'])], ['eq_band', new Set(['home'])]]),
    levelByCategoryId: new Map(), hasLevelData: false,
    ...over,
  }
}

describe('defaultEnvironmentId (Ort vor den Übungen, 18.12.)', () => {
  it('nimmt den Ort mit der höchsten Lastklasse, nicht den ersten', () => {
    expect(defaultEnvironmentId(maps(), [row('squat'), row('band_row'), row('plank')], slugs)).toBe('gym')
  })
  it('Gleichstand der Lastklasse: mehr verplanbare Übungen gewinnen', () => {
    const m = maps({ equipmentEnvs: new Map() }) // alles Equipment überall → beide Klasse 3
    const rows = [row('band_row'), row('plank'), row('squat'), { ...row('home_only_2') }]
    m.envByExercise.set('home_only_2', new Set(['home']))
    expect(defaultEnvironmentId(m, rows, slugs)).toBe('home')
  })
  it('ein oder kein Nutzer-Ort', () => {
    expect(defaultEnvironmentId(maps({ userEnvs: new Set(['home']) }), [], slugs)).toBe('home')
    expect(defaultEnvironmentId(maps({ userEnvs: new Set() }), [], slugs)).toBeNull()
  })
})

describe('environmentForDay', () => {
  it('fester Tages-Ort geht vor, sonst der Standard-Ort', () => {
    const forDay = environmentForDay(new Map([[2, 'home']]), 'gym')
    expect(forDay(2)).toBe('home')
    expect(forDay(4)).toBe('gym')
  })
})
