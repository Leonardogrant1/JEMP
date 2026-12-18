import { describe, it, expect } from 'vitest'
import { checkExerciseData, thinPriorityKeys, type CheckedExercise, missingBeginnerRules } from '../data-check'
import type { DosingRule } from '../../v2/dosing'
import type { PriorityRow } from '../types'

function ex(over: Partial<CheckedExercise>): CheckedExercise {
  return {
    id: over.slug ?? 'x', slug: 'x', name: 'X', category_slug: 'strength',
    body_region: null, dominant_region: null, strength_pattern: null, plyo_type: null,
    plyo_slot: null, plyo_direction: null, isometric_type: null, dosing_override: null,
    core_type: null, sprint_type: null, covered_patterns: null, laterality: 'bilateral',
    min_level: 1, max_level: 100, intensity_score: 5, measurement_type: 'reps',
    legacy_block_slugs: null, movement_type: 'sagittal', is_explosive: false, regions: null,
    roles: [], heavy_ok: false, focus: null, role_max_level: null, load_class: 1, user_level: null, power_type: null,
    is_live: true,
    ...over,
  }
}

const rule = (block_type: string, slot: string, unit: 'reps' | 'seconds', goal: DosingRule['goal'] = null): DosingRule[] =>
  ([1, 2, 3] as const).map((stufe) => ({
    block_type, goal, slot, stufe, unit, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 60,
  }))

// Vollständig genug für die Fälle unten: Kraft normal oben/unten, Accessory, Plyo.
const RULES: DosingRule[] = [
  ...rule('lower_strength', 'normal', 'reps'),
  ...rule('upper_strength', 'normal', 'reps'),
  ...rule('accessory', 'default', 'reps'),
  ...rule('plyo', 'explosive', 'reps'),
]

const check = (exercises: CheckedExercise[], rules: DosingRule[] = RULES) => checkExerciseData(exercises, rules, 'strength')

describe('checkExerciseData', () => {
  it('kraft ohne Muster ist ein Fehler', () => {
    const { errors } = check([ex({ slug: 'goblet_squat', roles: ['kraft'] })])
    expect(errors.some((e) => e.includes('goblet_squat') && e.includes('kraft ⇒ strength_pattern'))).toBe(true)
  })

  it('accessory ohne focus', () => {
    const { errors } = check([ex({ slug: 'nordic', roles: ['accessory'] })])
    expect(errors).toEqual([expect.stringContaining('nordic: accessory ⇒ focus')])
  })

  it('plyo ohne plyo_direction', () => {
    const { errors } = check([ex({ slug: 'box_jump', roles: ['plyo'], plyo_slot: 'explosive', power_type: 'plyometric' })])
    expect(errors).toEqual([expect.stringContaining('box_jump: plyo ⇒ plyo_direction')])
  })

  it('plyo ohne plyo_slot', () => {
    const { errors } = check([ex({ slug: 'box_jump', roles: ['plyo'], plyo_direction: 'vertical', power_type: 'plyometric' })])
    expect(errors).toEqual([expect.stringContaining('box_jump: plyo ⇒ plyo_slot')])
  })

  it('plyo ohne power_type', () => {
    const { errors } = check([ex({ slug: 'power_clean', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: 'vertical' })])
    expect(errors).toEqual(['power_clean: plyo ⇒ power_type'])
  })

  it('heavy_ok ohne kraft', () => {
    const { errors } = check([ex({ slug: 'nordic', roles: ['accessory'], focus: 'hamstring', heavy_ok: true })])
    expect(errors).toEqual([expect.stringContaining('nordic: heavy_ok ⇒ kraft')])
  })

  it('keine Rolle', () => {
    const { errors } = check([ex({ slug: 'easy_jog', roles: [] })])
    expect(errors).toEqual([expect.stringContaining('easy_jog: keine Rolle')])
  })

  it('Halte-Übung mit Rolle accessory ohne isometric-Regel', () => {
    const hold = ex({
      slug: 'copenhagen_plank', roles: ['accessory'], focus: 'leiste',
      isometric_type: 'yielding', measurement_type: 'duration',
    })
    const without = check([hold])
    expect(without.errors).toEqual([expect.stringMatching(/copenhagen_plank: .*accessory.*Dosierungsregel/)])
    const withRule = check([hold], [...RULES, ...rule('accessory', 'isometric_yielding', 'seconds')])
    expect(withRule.errors).toEqual([])
  })

  it('kraft unten prüft lower_strength, oben upper_strength', () => {
    const squat = ex({ slug: 'back_squat', roles: ['kraft'], strength_pattern: 'knee_dominant' })
    const press = ex({ slug: 'bench_press', roles: ['kraft'], strength_pattern: 'push_horizontal' })
    const onlyLower = rule('lower_strength', 'normal', 'reps')
    const onlyUpper = rule('upper_strength', 'normal', 'reps')
    expect(check([squat], onlyLower).errors).toEqual([])
    expect(check([squat], onlyUpper).errors).toEqual([expect.stringContaining('lower_strength')])
    expect(check([press], onlyUpper).errors).toEqual([])
    expect(check([press], onlyLower).errors).toEqual([expect.stringContaining('upper_strength')])
  })

  it('is_live=false wird nicht geprüft', () => {
    const { errors, warnings } = check([ex({ slug: 'retired', roles: [], is_live: false })])
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
  })

  it('vollständige Übungen ergeben keine Fehler', () => {
    const { errors } = check([
      ex({ slug: 'back_squat', roles: ['kraft'], strength_pattern: 'knee_dominant', heavy_ok: true }),
      ex({ slug: 'nordic', roles: ['accessory'], focus: 'hamstring' }),
      ex({ slug: 'box_jump', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: 'vertical', power_type: 'plyometric' }),
      ex({ slug: 'sprint_10', roles: ['sprint'], measurement_type: 'distance' }),
    ])
    expect(errors).toEqual([])
  })
})

describe('thinPriorityKeys', () => {
  const plyo = (slug: string, dir: string, power: 'plyometric' | 'ballistic' = 'plyometric') =>
    ex({ slug, roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: dir, power_type: power })
  const prio = (dimension: PriorityRow['dimension'], key: string, weight: number): PriorityRow => ({
    athletic_group: 'general', sport_id: null, dimension, key, weight,
  })

  it('2 laterale Plyo-Übungen bei Gewicht 3 sind zu dünn', () => {
    const exercises = [plyo('skater_jump', 'lateral'), plyo('lateral_bound', 'lateral')]
    expect(thinPriorityKeys(exercises, [prio('plyo_direction', 'lateral', 3)])).toEqual(['plyo_direction:lateral'])
  })

  it('Gewicht 0 wird nicht gewarnt, 3 Übungen reichen', () => {
    const exercises = [plyo('a', 'vertical'), plyo('b', 'vertical'), plyo('c', 'vertical')]
    expect(thinPriorityKeys(exercises, [
      prio('plyo_direction', 'vertical', 2),
      prio('plyo_direction', 'rotational', 0),
    ])).toEqual([])
  })

  it('power_type zählt Plyo-Übungen je Power-Art', () => {
    const exercises = [plyo('a', 'vertical'), plyo('b', 'lateral'), plyo('c', 'horizontal'), plyo('d', 'vertical', 'ballistic')]
    expect(thinPriorityKeys(exercises, [prio('power_type', 'max_jump', 2), prio('power_type', 'swing', 1)]))
      .toEqual(['power_type:swing'])
  })

  it('strength_plane zählt Muster-Familie und Ebene, inaktive nicht', () => {
    const k = (slug: string, pattern: string, plane: string, live = true) =>
      ex({ slug, roles: ['kraft'], strength_pattern: pattern, movement_type: plane, is_live: live })
    const exercises = [
      k('bench', 'push_horizontal', 'sagittal'),
      k('ohp', 'push_vertical', 'sagittal'),
      k('dip', 'push_vertical', 'sagittal'),
      k('lat_lunge', 'knee_dominant', 'frontal'),
      k('cossack', 'knee_dominant', 'frontal'),
      k('retired', 'knee_dominant', 'frontal', false),
    ]
    expect(thinPriorityKeys(exercises, [
      prio('strength_plane', 'push:sagittal', 1),
      prio('strength_plane', 'knee_dominant:frontal', 2),
    ])).toEqual(['strength_plane:knee_dominant:frontal'])
  })
})

describe('missingBeginnerRules (18.12.)', () => {
  it('meldet fehlende Einsteiger-Regeln je Kraftblock und Stufe; vollständig → leer', () => {
    expect(missingBeginnerRules(RULES)).toContain('lower_strength Stufe 1: keine Regel für Rolle beginner')
    const beginner = (['lower_strength', 'upper_strength'] as const).flatMap((block_type) => ([1, 2, 3] as const).map((stufe) => ({
      block_type, goal: null, slot: 'beginner', stufe, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90,
    })))
    expect(missingBeginnerRules([...RULES, ...beginner])).toEqual([])
  })
})
