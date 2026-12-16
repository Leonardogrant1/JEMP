import { describe, expect, it } from 'vitest'
import { applyLoads, buildLoadInputs, deloadLoad, planSessionLoadUpdates, resolveLoad, type LoadContext, type SessionLoadRow } from '../load'

const strength = { blockType: 'lower_strength', repsMin: 3, repsMax: 5, bodyweightKg: 80 }

describe('resolveLoad: letztes Gewicht → Assessment-1RM → Hint', () => {
  it('a) letztes Gewicht bleibt, wenn die Wiederholungen in der Spanne liegen', () => {
    expect(resolveLoad({ ...strength, exercise: { lastSet: { weight: 100, reps: 4 }, oneRm: 150 } }))
      .toEqual({ type: 'kg', value: 100, source: 'log' })
  })
  it('a) weicht die Spanne ab, wird über Brzycki auf reps_max + 2 umgerechnet (2,5-kg-Schritte)', () => {
    // 60 kg × 8 → 1RM 74,5 → auf 7 Wdh.: 62,1 → 62,5
    expect(resolveLoad({ ...strength, exercise: { lastSet: { weight: 60, reps: 8 } } }))
      .toEqual({ type: 'kg', value: 62.5, source: 'log' })
  })
  it('a) über 12 Wiederholungen wird nicht umgerechnet', () => {
    expect(resolveLoad({ ...strength, exercise: { lastSet: { weight: 40, reps: 15 } } }).value).toBe(40)
    expect(resolveLoad({ blockType: 'accessory', repsMin: 10, repsMax: 15, bodyweightKg: 80, exercise: { lastSet: { weight: 40, reps: 6 } } }).value).toBe(40)
  })
  it('a) Dauer-Übung: letztes Gewicht unverändert', () => {
    expect(resolveLoad({ blockType: 'core', repsMin: null, repsMax: null, bodyweightKg: 80, exercise: { lastSet: { weight: 24, reps: null } } }))
      .toEqual({ type: 'kg', value: 24, source: 'log' })
  })
  it('b) 1RM aus dem Assessment auf reps_max + 2 gerechnet', () => {
    // 100 kg → 7 Wdh.: 100 × 30/36 = 83,3 → 82,5
    expect(resolveLoad({ ...strength, exercise: { oneRm: 100 } })).toEqual({ type: 'kg', value: 82.5, source: 'one_rm' })
  })
  it('b) Zusatzgewicht (Weighted Pull-Up) rechnet über die Gesamtlast', () => {
    // (80 + 20) × 30/36 − 80 = 3,3 → 2,5
    expect(resolveLoad({ ...strength, exercise: { oneRm: 20, addsBodyweight: true } }))
      .toEqual({ type: 'kg', value: 2.5, source: 'one_rm' })
  })
  it('b) Zusatzgewicht ohne Körpergewicht im Profil → Hint', () => {
    expect(resolveLoad({ ...strength, bodyweightKg: null, exercise: { oneRm: 20, addsBodyweight: true } }).source).toBe('hint')
  })
  it('b) Zielspanne über 12 Wiederholungen → Hint', () => {
    expect(resolveLoad({ blockType: 'lower_strength', repsMin: 10, repsMax: 15, bodyweightKg: 80, exercise: { oneRm: 100 } }).source).toBe('hint')
  })
  it('c) ohne Logs und ohne 1RM: keine Zahl, interner Rückfallwert', () => {
    expect(resolveLoad({ ...strength, exercise: {} })).toEqual({ type: 'rpe', value: 7, source: 'hint' })
    expect(resolveLoad({ blockType: 'accessory', repsMin: 8, repsMax: 12, bodyweightKg: 80, exercise: {} }))
      .toEqual({ type: 'rpe', value: 6, source: 'hint' })
  })
})

const ex = (slug: string, over: Record<string, unknown> = {}) => ({
  exercise_slug: slug, target_reps_min: 3, target_reps_max: 5, target_duration_seconds: 0,
  target_distance_meters: -1, target_load_type: 'kg', target_load_value: 999, ...over,
})
const ctx: LoadContext = {
  bodyweightKg: 80,
  exercises: { back_squat: { oneRm: 100 }, hip_thrust: { lastSet: { weight: 90, reps: 5 } }, curl: {} },
}

describe('applyLoads überschreibt die Last des Modells', () => {
  it('setzt Last und Schnappschuss in Kraft-, Accessory-, Optional- und Core-Blöcken', () => {
    const blocks = [
      { block_type: 'lower_strength', exercises: [ex('back_squat'), ex('hip_thrust')] },
      { block_type: 'optional', exercises: [ex('curl', { target_reps_min: 8, target_reps_max: 12 })] },
    ]
    applyLoads(blocks, ctx)
    expect(blocks[0].exercises[0]).toMatchObject({ target_load_type: 'kg', target_load_value: 82.5, resolved_load: { source: 'one_rm' } })
    expect(blocks[0].exercises[1]).toMatchObject({ target_load_type: 'kg', target_load_value: 90, resolved_load: { source: 'log' } })
    expect(blocks[1].exercises[0]).toMatchObject({ target_load_type: 'rpe', target_load_value: 6, resolved_load: { source: 'hint' } })
  })
  it('Körpergewichtsübungen (nicht im Kontext) und andere Blöcke bleiben unberührt', () => {
    const blocks = [
      { block_type: 'lower_strength', exercises: [ex('pistol_squat', { target_load_type: 'bodyweight', target_load_value: -1 })] },
      { block_type: 'plyo', exercises: [ex('back_squat')] },
    ]
    applyLoads(blocks, ctx)
    expect(blocks[0].exercises[0]).toMatchObject({ target_load_type: 'bodyweight', target_load_value: -1 })
    expect((blocks[0].exercises[0] as any).resolved_load).toBeUndefined()
    expect(blocks[1].exercises[0].target_load_value).toBe(999)
  })
})

describe('planSessionLoadUpdates: Neu-Auflösung beim Öffnen einer Session', () => {
  const row = (over: Partial<SessionLoadRow> = {}): SessionLoadRow => ({
    id: 'r1', exercise_id: 'e1', block_type: 'lower_strength', measurement_type: 'reps',
    target_reps_min: 3, target_reps_max: 5, target_distance_meters: null,
    target_load_type: 'rpe', target_load_value: 7, resolved_load: { type: 'rpe', value: 7, source: 'hint' }, ...over,
  })
  const args = (exercises: Record<string, object>) => ({ bodyweightKg: 80, exercisesById: exercises })

  it('aus dem Hint wird das letzte Gewicht, sobald es einen Log gibt', () => {
    expect(planSessionLoadUpdates([row()], args({ e1: { lastSet: { weight: 100, reps: 5 } } }))).toEqual([{
      id: 'r1', patch: { target_load_type: 'kg', target_load_value: 100, resolved_load: { type: 'kg', value: 100, source: 'log' } },
    }])
  })
  it('gleicher Stand → kein Update', () => {
    expect(planSessionLoadUpdates([row()], args({ e1: {} }))).toEqual([])
  })
  it('von Hand oder per Tausch geänderte Zeilen bleiben', () => {
    expect(planSessionLoadUpdates([row({ target_load_type: 'kg', target_load_value: 55 })], args({ e1: { lastSet: { weight: 100, reps: 5 } } }))).toEqual([])
  })
  it('Übungen außerhalb des Kontexts bleiben', () => {
    expect(planSessionLoadUpdates([row()], args({}))).toEqual([])
  })
  it('Altplan mit rpe: wird aufgelöst — aus Log oder als Hinweis', () => {
    const legacy = row({ resolved_load: null, target_load_type: 'rpe', target_load_value: 8 })
    expect(planSessionLoadUpdates([legacy], args({ e1: { lastSet: { weight: 40, reps: 5 } } }))[0].patch)
      .toEqual({ target_load_type: 'kg', target_load_value: 40, resolved_load: { type: 'kg', value: 40, source: 'log' } })
    expect(planSessionLoadUpdates([legacy], args({ e1: {} }))[0].patch.resolved_load).toEqual({ type: 'rpe', value: 7, source: 'hint' })
  })
  it('Altplan mit kg vom Modell: nur Log oder 1RM ersetzen die Zahl, der Hinweis nicht', () => {
    const legacy = row({ resolved_load: null, target_load_type: 'kg', target_load_value: 8 })
    expect(planSessionLoadUpdates([legacy], args({ e1: {} }))).toEqual([])
    expect(planSessionLoadUpdates([legacy], args({ e1: { oneRm: 100 } }))[0].patch.target_load_value).toBe(82.5)
  })
  it('Altplan ohne Last vom Modell (Körpergewicht) bleibt', () => {
    expect(planSessionLoadUpdates([row({ resolved_load: null, target_load_type: 'bodyweight', target_load_value: 0 })], args({ e1: { oneRm: 100 } }))).toEqual([])
  })
})

describe('buildLoadInputs', () => {
  it('nimmt den jüngsten 1RM-Wert der zugeordneten Metrik und den schwersten Satz', () => {
    const inputs = buildLoadInputs({
      exercises: [{ id: 'squat', one_rm_metric_id: 'm1' }, { id: 'pull', one_rm_metric_id: 'm2', load_adds_bodyweight: true }, { id: 'curl' }],
      topSets: [{ exercise_id: 'curl', load_value: '12.5', reps: 10 }],
      oneRmEntries: [{ metric_id: 'm1', value: '120' }, { metric_id: 'm1', value: '100' }],
    })
    expect(inputs.get('squat')).toEqual({ oneRm: 120 })
    expect(inputs.get('pull')).toEqual({ addsBodyweight: true })
    expect(inputs.get('curl')).toEqual({ lastSet: { weight: 12.5, reps: 10 } })
  })
})

describe('deloadLoad', () => {
  it('nimmt 10 % und rundet auf 2,5 kg', () => {
    expect(deloadLoad({ type: 'kg', value: 60, source: 'log' })).toEqual({ type: 'kg', value: 55, source: 'log' })
    expect(deloadLoad({ type: 'kg', value: 100, source: 'log' }).value).toBe(90)
  })
  it('rpe bleibt unverändert', () => {
    const hint = { type: 'rpe' as const, value: 7, source: 'hint' as const }
    expect(deloadLoad(hint)).toEqual(hint)
  })
  it('ein Ergebnis von 0 oder weniger lässt den Wert stehen', () => {
    expect(deloadLoad({ type: 'kg', value: 2.5, source: 'log' }).value).toBe(2.5)
  })
})

describe('planSessionLoadUpdates: deload', () => {
  const row = (over: Partial<SessionLoadRow> = {}): SessionLoadRow => ({
    id: 'r1', exercise_id: 'e1', block_type: 'lower_strength', measurement_type: 'reps',
    target_reps_min: 3, target_reps_max: 5, target_distance_meters: null,
    target_load_type: 'kg', target_load_value: 55, resolved_load: { type: 'kg', value: 55, source: 'log' }, deload: true, ...over,
  })
  const args = (lastWeight: number) => ({ bodyweightKg: 80, exercisesById: { e1: { lastSet: { weight: lastWeight, reps: 5 } } } })

  it('wendet deloadLoad auf den neu aufgelösten Wert an', () => {
    expect(planSessionLoadUpdates([row()], args(70))).toEqual([{
      id: 'r1', patch: { target_load_type: 'kg', target_load_value: 62.5, resolved_load: { type: 'kg', value: 62.5, source: 'log' } },
    }])
  })
  it('gleicher Stand → kein Update (idempotent)', () => {
    expect(planSessionLoadUpdates([row()], args(60))).toEqual([])
  })
  it('ohne deload gilt der volle Wert', () => {
    expect(planSessionLoadUpdates([row({ deload: false })], args(70))[0].patch.target_load_value).toBe(70)
  })
})
