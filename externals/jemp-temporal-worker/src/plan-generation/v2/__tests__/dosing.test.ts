import { describe, expect, it } from 'vitest'
import { deloadSets, DosingRuleMissingError, dosingSlot, resolveDosing, stufeFor, type DosingExercise } from '../dosing'
import { DOSING_RULE_SEED } from '../dosing-rules-seed'

const exercise = (over: Partial<DosingExercise> = {}): DosingExercise => ({
  slug: 'x', measurement_type: 'reps', laterality: 'bilateral',
  plyo_slot: null, isometric_type: null, dosing_override: null, ...over,
})
const resolve = (over: Partial<Parameters<typeof resolveDosing>[0]> = {}) => resolveDosing({
  exercise: exercise(), blockType: 'plyo', goal: 'strength', completedCount: 0, mode: 'normal',
  rules: DOSING_RULE_SEED, ...over,
})
/** Kurzform „Sätze × Wdh./Sekunden, Pause" für die Wertetabellen. */
const dose = (over: Parameters<typeof resolve>[0]) => {
  const r = resolve(over)
  const amount = r.unit === 'seconds' ? `${r.seconds}s` : r.repsMin === r.repsMax ? `${r.repsMin}` : `${r.repsMin}-${r.repsMax}`
  return `${r.sets}x${amount} r${r.restSeconds}`
}
/** completedCount, das die jeweilige Stufe ergibt. */
const COUNT = { 1: 0, 2: 2, 3: 4 } as const
const perStufe = (over: Parameters<typeof resolve>[0]) =>
  ([1, 2, 3] as const).map((s) => dose({ ...over, completedCount: COUNT[s] }))

describe('stufeFor', () => {
  it.each([[0, 1], [1, 1], [2, 2], [3, 2], [4, 3], [5, 3]])('%i Abschlüsse → Stufe %i', (count, stufe) => {
    expect(stufeFor(count, 'normal')).toBe(stufe)
  })
  it('reduced senkt die Stufe um 1, nie unter 1', () => {
    expect(stufeFor(4, 'reduced')).toBe(2)
    expect(stufeFor(2, 'reduced')).toBe(1)
    expect(stufeFor(0, 'reduced')).toBe(1)
  })
})

describe('resolveDosing — Plyo', () => {
  it.each([
    ['landing', 'reps', ['3x3 r75', '3x4 r75', '3x5 r75']],
    ['explosive', 'reps', ['3x4 r105', '4x4 r105', '4x5 r105']],
    ['reactive', 'reps', ['3x6 r75', '3x8 r75', '3x10 r75']],
    ['reactive', 'duration', ['3x10s r50', '3x12s r50', '3x15s r50']],
  ] as const)('%s (%s) je Stufe', (plyo_slot, measurement_type, expected) => {
    expect(perStufe({ exercise: exercise({ plyo_slot, measurement_type }) })).toEqual(expected)
  })
  it('ist vom Ziel unabhängig (Regel mit goal = null greift)', () => {
    const ex = exercise({ plyo_slot: 'explosive' })
    expect(dose({ exercise: ex, goal: 'hypertrophy' })).toBe(dose({ exercise: ex, goal: 'strength' }))
  })
})

describe('resolveDosing — Kraft', () => {
  it.each([
    ['lower_strength', 'strength', 'heavy', ['3x3-5 r180', '4x3-5 r180', '4x3-5 r180']],
    ['upper_strength', 'strength', 'heavy', ['3x3-5 r150', '4x3-5 r150', '4x3-5 r150']],
    ['lower_strength', 'strength', 'normal', ['2x5-8 r120', '3x5-8 r120', '3x5-8 r120']],
    ['upper_strength', 'strength', 'normal', ['2x5-8 r90', '3x5-8 r90', '3x5-8 r90']],
    ['lower_strength', 'strength', 'light', ['2x8-10 r75', '2x8-10 r75', '2x8-10 r75']],
    ['upper_strength', 'strength', 'light', ['2x8-10 r60', '2x8-10 r60', '2x8-10 r60']],
    ['lower_strength', 'hypertrophy', 'heavy', ['3x6-10 r120', '4x6-10 r120', '4x6-10 r120']],
    ['upper_strength', 'hypertrophy', 'heavy', ['3x6-10 r90', '4x6-10 r90', '4x6-10 r90']],
    ['lower_strength', 'hypertrophy', 'normal', ['2x8-12 r90', '3x8-12 r90', '3x8-12 r90']],
    ['upper_strength', 'hypertrophy', 'normal', ['2x8-12 r75', '3x8-12 r75', '3x8-12 r75']],
    ['lower_strength', 'hypertrophy', 'light', ['2x10-15 r60', '3x10-15 r60', '3x10-15 r60']],
    ['upper_strength', 'hypertrophy', 'light', ['2x10-15 r60', '3x10-15 r60', '3x10-15 r60']],
  ] as const)('%s / %s / %s je Stufe', (blockType, goal, role, expected) => {
    expect(perStufe({ blockType, goal, role })).toEqual(expected)
  })
  it('gleiche Übung, anderes Ziel → andere Dosierung', () => {
    const args = { blockType: 'lower_strength', role: 'heavy', completedCount: 4 } as const
    expect(dose({ ...args, goal: 'strength' })).toBe('4x3-5 r180')
    expect(dose({ ...args, goal: 'hypertrophy' })).toBe('4x6-10 r120')
  })
  it.each(['lower_strength', 'upper_strength'])('überwindende Isometrie in %s: 3x5s / 4x5s, zielunabhängig', (blockType) => {
    const ex = exercise({ isometric_type: 'overcoming', measurement_type: 'duration' })
    expect(perStufe({ blockType, exercise: ex, role: 'heavy', goal: 'hypertrophy' }))
      .toEqual(['3x5s r90', '4x5s r90', '4x5s r90'])
  })
  it('ohne Rolle gibt es im Kraftblock keinen Slot — Fehler', () => {
    expect(() => resolve({ blockType: 'lower_strength' })).toThrow(DosingRuleMissingError)
  })
})

describe('resolveDosing — übrige Blöcke', () => {
  it.each([
    ['accessory', 'strength', 'reps', ['2x8-12 r60', '3x8-12 r60', '3x8-12 r60']],
    ['accessory', 'hypertrophy', 'reps', ['2x10-15 r45', '3x10-15 r45', '3x10-15 r45']],
    ['accessory', 'strength', 'duration', ['2x20s r30', '3x30s r30', '3x30s r30']],
    ['accessory', 'hypertrophy', 'duration', ['2x20s r30', '3x30s r30', '3x30s r30']],
    ['optional', 'strength', 'reps', ['2x10-15 r45', '3x10-15 r45', '3x10-15 r45']],
    ['optional', 'hypertrophy', 'reps', ['2x10-15 r45', '3x10-15 r45', '3x10-15 r45']],
    ['optional', 'strength', 'duration', ['2x20s r30', '3x30s r30', '3x30s r30']],
    ['core', 'strength', 'reps', ['3x8-12 r50', '3x10-15 r50', '3x10-15 r50']],
    ['mobility', 'strength', 'duration', ['1x30s r0', '2x30s r0', '2x30s r0']],
    ['warmup', 'strength', 'reps', ['1x8-10 r0', '1x8-10 r0', '1x8-10 r0']],
    ['warmup', 'strength', 'duration', ['1x25s r0', '1x25s r0', '1x25s r0']],
    ['cooldown', 'strength', 'duration', ['1x45s r0', '1x45s r0', '1x45s r0']],
  ] as const)('%s / %s (%s) je Stufe', (blockType, goal, measurement_type, expected) => {
    expect(perStufe({ blockType, goal, exercise: exercise({ measurement_type }) })).toEqual(expected)
  })
  it('haltende Isometrie im Core: 3x20s / 3x35s', () => {
    const ex = exercise({ isometric_type: 'yielding', measurement_type: 'duration' })
    expect(perStufe({ blockType: 'core', exercise: ex })).toEqual(['3x20s r50', '3x35s r50', '3x35s r50'])
  })
})

describe('resolveDosing — Einheit', () => {
  it('reps_or_duration nimmt die Wdh.-Regel, wenn es eine gibt', () => {
    expect(dose({ blockType: 'warmup', exercise: exercise({ measurement_type: 'reps_or_duration' }) })).toBe('1x8-10 r0')
  })
  it('reps_or_duration weicht auf Sekunden aus, wenn der Block nur die kennt', () => {
    expect(dose({ blockType: 'cooldown', exercise: exercise({ measurement_type: 'reps_or_duration' }) })).toBe('1x45s r0')
  })
  it('eine reine Wdh.-Übung bekommt NIE die Sekunden-Regel', () => {
    expect(() => resolve({ blockType: 'cooldown' })).toThrow(DosingRuleMissingError)
  })
  it('Distanz-Übungen liegen außerhalb des Regelsystems', () => {
    expect(() => resolve({ blockType: 'warmup', exercise: exercise({ measurement_type: 'distance' }) }))
      .toThrow(DosingRuleMissingError)
  })
})

describe('resolveDosing — reduced', () => {
  it('senkt erst die Stufe, dann einen Satz', () => {
    // Stufe 3 (4x5) → Stufe 2 (4x4) → 3 Sätze
    expect(dose({ exercise: exercise({ plyo_slot: 'explosive' }), completedCount: 4, mode: 'reduced' })).toBe('3x4 r105')
  })
  it('geht nie unter 2 Sätze', () => {
    expect(dose({ blockType: 'lower_strength', role: 'normal', completedCount: 0, mode: 'reduced' })).toBe('2x5-8 r120')
  })
  it('hebt Ein-Satz-Regeln nicht auf 2 an', () => {
    expect(dose({ blockType: 'warmup', mode: 'reduced' })).toBe('1x8-10 r0')
  })
  it('lässt die Pause unverändert (Intensität bleibt)', () => {
    expect(resolve({ blockType: 'lower_strength', role: 'heavy', completedCount: 4, mode: 'reduced' }).restSeconds).toBe(180)
  })
})

describe('resolveDosing — Seiten und Deckel', () => {
  it.each([['unilateral', true], ['alternating', true], ['bilateral', false], [null, false]] as const)(
    'laterality %s → perSide %s', (laterality, perSide) => {
      expect(resolve({ exercise: exercise({ plyo_slot: 'landing', laterality }) }).perSide).toBe(perSide)
    })
  it('dosing_override deckelt Sätze und Wdh. (Depth Jump auf Stufe 3 → 3x5)', () => {
    const depthJump = exercise({ plyo_slot: 'explosive', dosing_override: { max_sets: 3, max_reps: 5 } })
    expect(dose({ exercise: depthJump, completedCount: 4 })).toBe('3x5 r105')
  })
  it('der Deckel hebt nichts an', () => {
    const ex = exercise({ plyo_slot: 'explosive', dosing_override: { max_sets: 6, max_reps: 10 } })
    expect(dose({ exercise: ex })).toBe('3x4 r105')
  })
  it('max_reps deckelt beide Enden einer Spanne', () => {
    const ex = exercise({ dosing_override: { max_reps: 6 } })
    expect(dose({ blockType: 'lower_strength', role: 'normal', exercise: ex })).toBe('2x5-6 r120')
  })
  it('Rolle beginner: 3 Sätze auch an reduzierten Tagen (Einsteiger 3 × 8–10)', () => {
    const rules = [{ block_type: 'lower_strength', goal: null, slot: 'beginner', stufe: 1 as const, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90 }]
    const r = resolve({ blockType: 'lower_strength', role: 'beginner', mode: 'reduced', rules, exercise: exercise({}) })
    expect([r.sets, r.repsMin, r.repsMax, r.restSeconds]).toEqual([3, 8, 10, 90])
  })
  it('min_reps: schwer 3–5 wird 5–8, eine Spanne darüber bleibt (DB Bulgarian Split Squat)', () => {
    const ex = exercise({ dosing_override: { min_reps: 5 } })
    expect(dose({ blockType: 'lower_strength', role: 'heavy', exercise: ex })).toBe('3x5-8 r180')
    expect(dose({ blockType: 'lower_strength', role: 'normal', exercise: ex })).toBe('2x5-8 r120')
    expect(dose({ blockType: 'lower_strength', role: 'light', exercise: ex })).toBe('2x8-10 r75')
  })
  it('der Deckel greift nach dem reduced-Abzug', () => {
    const ex = exercise({ plyo_slot: 'explosive', dosing_override: { max_sets: 3 } })
    // Stufe 2 (4x4) → reduced 3 Sätze → Deckel 3 lässt es bei 3
    expect(dose({ exercise: ex, completedCount: 4, mode: 'reduced' })).toBe('3x4 r105')
  })
})

describe('resolveDosing — fehlende Regel', () => {
  it('wirft statt einen Standardwert zu liefern', () => {
    expect(() => resolve({ blockType: 'conditioning' })).toThrow(DosingRuleMissingError)
  })
  it('Plyo-Block ohne plyo_slot → Fehler mit Übung und Block im Text', () => {
    expect(() => resolve({ exercise: exercise({ slug: 'leg_swing' }) })).toThrow(/leg_swing.*plyo/)
  })
  it('haltende Isometrie im Kraftblock hat keine Regel', () => {
    const wallSit = exercise({ isometric_type: 'yielding', measurement_type: 'duration' })
    expect(() => resolve({ blockType: 'lower_strength', role: 'normal', exercise: wallSit })).toThrow(DosingRuleMissingError)
  })
})

describe('dosingSlot', () => {
  it('Plyo → plyo_slot, Kraft → Rolle, Isometrie → Typ, sonst default', () => {
    expect(dosingSlot(exercise({ plyo_slot: 'reactive' }), 'plyo')).toBe('reactive')
    expect(dosingSlot(exercise(), 'upper_strength', 'heavy')).toBe('heavy')
    expect(dosingSlot(exercise({ isometric_type: 'overcoming' }), 'upper_strength', 'heavy')).toBe('isometric_overcoming')
    expect(dosingSlot(exercise({ isometric_type: 'yielding' }), 'core')).toBe('isometric_yielding')
    expect(dosingSlot(exercise(), 'accessory')).toBe('default')
  })
  it('Rahmen-Blöcke behandeln einen Hold als default (Deep Squat Hold im Cooldown)', () => {
    const hold = exercise({ isometric_type: 'yielding', measurement_type: 'duration' })
    expect(dosingSlot(hold, 'cooldown')).toBe('default')
    expect(dose({ blockType: 'cooldown', exercise: hold })).toBe('1x45s r0')
  })
})

describe('Startwerte', () => {
  it('kennen keine doppelte Kombination', () => {
    const keys = DOSING_RULE_SEED.map((r) => [r.block_type, r.goal, r.slot, r.stufe, r.unit].join('|'))
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('deloadSets', () => {
  it.each([[7, 4], [5, 3], [4, 2], [3, 2], [2, 1], [1, 1]])('halbiert, aufgerundet, min. 1: %i Sätze → %i', (sets, expected) => {
    expect(deloadSets(sets)).toBe(expected)
  })
})

describe('resolveDosing — deload', () => {
  it('senkt die Stufe nicht', () => {
    expect(stufeFor(5, 'deload')).toBe(3)
    expect(stufeFor(0, 'deload')).toBe(1)
  })
  it('wie normal — halbiert wird erst nach den Zusatzsätzen (applyDeloadSets, 18.12.)', () => {
    const over = { blockType: 'lower_strength', role: 'heavy' as const, completedCount: 0 }
    expect(dose({ ...over, mode: 'deload' })).toBe(dose({ ...over, mode: 'normal' }))
    const stufe3 = { ...over, completedCount: 4 }
    expect(dose({ ...stufe3, mode: 'deload' })).toBe('4x3-5 r180')
  })
  it('Ein-Satz-Regeln bleiben bei 1', () => {
    expect(dose({ blockType: 'warmup', mode: 'deload' })).toBe('1x8-10 r0')
  })
  it('der Deckel greift nach dem Deload-Abzug', () => {
    const ex = exercise({ plyo_slot: 'explosive', dosing_override: { max_sets: 2 } })
    expect(dose({ exercise: ex, completedCount: 4, mode: 'deload' })).toBe('2x5 r105')
  })
})

describe('resolveDosing — deload auf reduced-Basis (v3, Spielwochen-Tag)', () => {
  it('Stufe und Sätze wie reduced (halbiert wird danach), Wdh./Pause wie reduced', () => {
    const ex = exercise({ plyo_slot: 'explosive' })
    // Stufe 3 → reduced Stufe 2: 4x4 → reduced 3x4
    expect(dose({ exercise: ex, completedCount: 4, mode: 'reduced' })).toBe('3x4 r105')
    expect(dose({ exercise: ex, completedCount: 4, mode: 'deload', reducedBase: true })).toBe('3x4 r105')
    expect(stufeFor(4, 'deload', true)).toBe(2)
  })
  it('ohne mode deload wirkungslos', () => {
    const over = { blockType: 'lower_strength', role: 'heavy' as const, completedCount: 4 }
    expect(dose({ ...over, mode: 'normal', reducedBase: true })).toBe(dose({ ...over, mode: 'normal' }))
  })
})
