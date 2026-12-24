import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyDosingRules, dosableInBlock, planSessionDosingUpdates, type DosingContext, type DosingSnapshot, type SessionDosingRow, withExtraSets } from '../apply-dosing'
import type { DosingExercise } from '../dosing'
import { DOSING_RULE_SEED } from '../dosing-rules-seed'

const meta = (slug: string, over: Partial<DosingExercise> = {}): DosingExercise => ({
  slug, measurement_type: 'reps', laterality: 'bilateral', plyo_slot: null, isometric_type: null, dosing_override: null, ...over,
})
const ctx = (over: Partial<DosingContext> = {}): DosingContext => ({
  goal: 'strength', rules: DOSING_RULE_SEED, completedBySlug: {},
  exercises: {
    box_jump: meta('box_jump', { plyo_slot: 'explosive' }),
    squat: meta('squat'), curl: meta('curl'),
    plank: meta('plank', { isometric_type: 'yielding', measurement_type: 'duration' }),
    stretch: meta('stretch', { measurement_type: 'duration' }),
    shuffle: meta('shuffle', { measurement_type: 'distance' }),
  },
  ...over,
})
const llm = (slug: string, over: Record<string, unknown> = {}) => ({
  exercise_slug: slug, target_sets: 9, target_reps_min: 9, target_reps_max: 9,
  target_duration_seconds: 99, target_distance_meters: -1, target_rest_seconds: 999, ...over,
})

describe('applyDosingRules', () => {
  it('überschreibt die LLM-Dosierung mit der Regel', () => {
    const blocks = [{ block_type: 'plyo', exercises: [llm('box_jump')] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({
      target_sets: 3, target_reps_min: 4, target_reps_max: 4, target_duration_seconds: 0, target_rest_seconds: 105,
    })
  })
  it('Sekunden-Regel nullt die Wiederholungen', () => {
    const blocks = [{ block_type: 'core', exercises: [llm('plank')] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({
      target_sets: 3, target_reps_min: 0, target_reps_max: 0, target_duration_seconds: 20, target_rest_seconds: 50,
    })
  })
  it('Kraft: die Rolle kommt aus pattern_emphasis, ohne Zuordnung ist es die Ergänzung (light)', () => {
    const blocks = [{ block_type: 'lower_strength', exercises: [llm('squat', { pattern_emphasis: 'heavy' }), llm('curl')] }]
    applyDosingRules(blocks, ctx({ completedBySlug: { squat: 4 } }), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({ target_sets: 4, target_reps_min: 3, target_reps_max: 5, target_rest_seconds: 180 })
    expect(blocks[0].exercises[1]).toMatchObject({ target_sets: 2, target_reps_min: 8, target_reps_max: 10, target_rest_seconds: 75 })
  })
  it('Einsteiger (v3): schwer und normal → Rolle beginner 3 × 8–10, 90 s; leicht bleibt; Neu-Auflösung stabil', () => {
    const beginnerRules = (['lower_strength', 'upper_strength'] as const).flatMap((block_type) => ([1, 2, 3] as const).map((stufe) => ({
      block_type, goal: null, slot: 'beginner', stufe, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90,
    })))
    const c = ctx({ rules: [...DOSING_RULE_SEED, ...beginnerRules] })
    const blocks = [{ block_type: 'lower_strength', exercises: [
      llm('squat', { pattern_emphasis: 'heavy', assigned_pattern: 'knee_dominant' }),
      llm('curl', { pattern_emphasis: 'normal', assigned_pattern: 'hinge' }),
      llm('box_jump'),
    ] }]
    c.exercises.box_jump = meta('box_jump')
    applyDosingRules(blocks, c, 'normal', { beginner: true })
    expect(blocks[0].exercises[0]).toMatchObject({ target_sets: 3, target_reps_min: 8, target_reps_max: 10, target_rest_seconds: 90 })
    expect((blocks[0].exercises[0] as any).resolved_dosing.role).toBe('beginner')
    expect(blocks[0].exercises[1]).toMatchObject({ target_sets: 3, target_reps_min: 8, target_reps_max: 10, target_rest_seconds: 90 })
    expect((blocks[0].exercises[2] as any).resolved_dosing.role).toBe('light')
    const row = blocks[0].exercises[0] as any
    const updates = planSessionDosingUpdates([{ id: 'r1', exercise_id: 'squat', block_type: 'lower_strength', exercise: c.exercises.squat,
      target_sets: row.target_sets, target_reps_min: row.target_reps_min, target_reps_max: row.target_reps_max,
      target_duration_seconds: row.target_duration_seconds, target_distance_meters: null, target_rest_seconds: row.target_rest_seconds,
      resolved_dosing: row.resolved_dosing }], { goal: 'strength', rules: c.rules, completedByExerciseId: {} })
    expect(updates).toEqual([])
  })
  it('Körpergewicht (v3, 20.12.): Hauptübungen ohne Zusatzlast → Rolle beginner 3 × 8–10, die anderen bleiben', () => {
    const beginnerRules = (['lower_strength', 'upper_strength'] as const).flatMap((block_type) => ([1, 2, 3] as const).map((stufe) => ({
      block_type, goal: null, slot: 'beginner', stufe, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90,
    })))
    const c = ctx({ rules: [...DOSING_RULE_SEED, ...beginnerRules] })
    const blocks = [{ block_type: 'lower_strength', exercises: [
      llm('squat', { pattern_emphasis: 'heavy', assigned_pattern: 'knee_dominant' }),
      llm('curl', { pattern_emphasis: 'normal', assigned_pattern: 'hinge' }),
    ] }]
    applyDosingRules(blocks, c, 'normal', { bodyweightSlugs: new Set(['curl']) })
    expect((blocks[0].exercises[0] as any).resolved_dosing.role).toBe('heavy')
    expect(blocks[0].exercises[1]).toMatchObject({ target_sets: 3, target_reps_min: 8, target_reps_max: 10, target_rest_seconds: 90 })
    expect((blocks[0].exercises[1] as any).resolved_dosing.role).toBe('beginner')
  })
  it('nur die ERSTE Übung eines Musters trägt dessen Rolle — die zweite ist die Ergänzung', () => {
    const blocks = [{ block_type: 'lower_strength', exercises: [
      llm('squat', { pattern_emphasis: 'heavy', assigned_pattern: 'hinge' }),
      llm('curl', { pattern_emphasis: 'heavy', assigned_pattern: 'hinge' }),
    ] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect((blocks[0].exercises[0] as any).resolved_dosing.role).toBe('heavy')
    expect((blocks[0].exercises[1] as any).resolved_dosing.role).toBe('light')
    expect(blocks[0].exercises[1]).toMatchObject({ target_sets: 2, target_reps_min: 8, target_rest_seconds: 75 })
  })
  it('die Stufe hängt an den Abschlüssen der einzelnen Übung', () => {
    const blocks = [{ block_type: 'plyo', exercises: [llm('box_jump')] }]
    applyDosingRules(blocks, ctx({ completedBySlug: { box_jump: 4 } }), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({ target_sets: 4, target_reps_max: 5 })
  })
  it('schreibt den Schnappschuss für die spätere Neu-Auflösung mit', () => {
    const blocks = [{ block_type: 'plyo', exercises: [llm('box_jump')] }]
    applyDosingRules(blocks, ctx(), 'reduced')
    expect((blocks[0].exercises[0] as any).resolved_dosing).toEqual({
      sets: 2, reps_min: 4, reps_max: 4, seconds: null, rest_seconds: 105, stufe: 1, mode: 'reduced', role: null,
    })
  })
  it('lässt Blöcke außerhalb des Regelsystems unangetastet', () => {
    const blocks = [{ block_type: 'sprint', exercises: [llm('box_jump')] }, { block_type: 'conditioning', exercises: [llm('curl')] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect(blocks[0].exercises[0].target_sets).toBe(9)
    expect(blocks[1].exercises[0].target_sets).toBe(9)
  })
  it('Optional läuft über die Regeln: Wdh. bzw. Sekunden je nach Übung', () => {
    const blocks = [{ block_type: 'optional', exercises: [llm('curl'), llm('stretch')] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({ target_sets: 2, target_reps_min: 10, target_reps_max: 15, target_duration_seconds: 0, target_rest_seconds: 45 })
    expect(blocks[0].exercises[1]).toMatchObject({ target_sets: 2, target_reps_max: 0, target_duration_seconds: 20, target_rest_seconds: 30 })
  })
  it('lässt Distanz-Übungen unangetastet (der Rückweg ist die Pause)', () => {
    const blocks = [{ block_type: 'warmup', exercises: [llm('shuffle', { target_distance_meters: 20, target_rest_seconds: 30 })] }]
    applyDosingRules(blocks, ctx(), 'normal')
    expect(blocks[0].exercises[0]).toMatchObject({ target_sets: 9, target_rest_seconds: 30 })
  })
  it('wirft bei fehlender Regel statt die LLM-Werte stehen zu lassen', () => {
    const blocks = [{ block_type: 'plyo', exercises: [llm('squat')] }]
    expect(() => applyDosingRules(blocks, ctx(), 'normal')).toThrow(/squat.*plyo/)
  })
  it('wirft, wenn die Übung im Kontext fehlt', () => {
    const blocks = [{ block_type: 'plyo', exercises: [llm('unknown')] }]
    expect(() => applyDosingRules(blocks, ctx(), 'normal')).toThrow(/unknown/)
  })
})

describe('dosableInBlock', () => {
  it('Plyo-Block verlangt einen plyo_slot', () => {
    expect(dosableInBlock(meta('box_jump', { plyo_slot: 'explosive' }), 'plyo', ctx())).toBe(true)
    expect(dosableInBlock(meta('leg_swing', { measurement_type: 'duration' }), 'plyo', ctx())).toBe(false)
  })
  it('Halte-Übung im Kraftblock hat keine Regel', () => {
    expect(dosableInBlock(meta('wall_sit', { isometric_type: 'yielding', measurement_type: 'duration' }), 'lower_strength', ctx())).toBe(false)
  })
  it('Blöcke außerhalb des Regelsystems und Distanz-Übungen sind immer zulässig', () => {
    expect(dosableInBlock(meta('curl'), 'conditioning', ctx())).toBe(true)
    expect(dosableInBlock(meta('shuffle', { measurement_type: 'distance' }), 'warmup', ctx())).toBe(true)
  })
})

describe('planSessionDosingUpdates', () => {
  const snapshot: DosingSnapshot = { sets: 3, reps_min: 4, reps_max: 4, seconds: null, rest_seconds: 105, stufe: 1, mode: 'normal', role: null }
  const row = (over: Partial<SessionDosingRow> = {}): SessionDosingRow => ({
    id: 'r1', exercise_id: 'e1', block_type: 'plyo', exercise: meta('box_jump', { plyo_slot: 'explosive' }),
    target_sets: 3, target_reps_min: 4, target_reps_max: 4, target_duration_seconds: null,
    target_distance_meters: null, target_rest_seconds: 105, resolved_dosing: snapshot, ...over,
  })
  const args = (completed: Record<string, number> = {}) => ({ goal: 'strength' as const, rules: DOSING_RULE_SEED, completedByExerciseId: completed })

  it('ändert nichts, solange sich die Logs nicht ändern (idempotent)', () => {
    expect(planSessionDosingUpdates([row()], args())).toEqual([])
  })
  it('hebt die Dosierung an, wenn die Übung inzwischen öfter abgeschlossen wurde', () => {
    const updates = planSessionDosingUpdates([row()], args({ e1: 2 }))
    expect(updates).toEqual([{ id: 'r1', patch: {
      target_sets: 4, target_reps_min: 4, target_reps_max: 4, target_duration_seconds: null, target_rest_seconds: 105,
      resolved_dosing: { ...snapshot, sets: 4, stufe: 2 },
    } }])
  })
  it('ein zweiter Lauf nach dem Update ändert nichts mehr', () => {
    const [u] = planSessionDosingUpdates([row()], args({ e1: 2 }))
    expect(planSessionDosingUpdates([row(u.patch as any)], args({ e1: 2 }))).toEqual([])
  })
  it('fasst geänderte Werte nicht an (Tausch oder manuelle Änderung)', () => {
    expect(planSessionDosingUpdates([row({ target_sets: 5 })], args({ e1: 4 }))).toEqual([])
    expect(planSessionDosingUpdates([row({ target_rest_seconds: 60 })], args({ e1: 4 }))).toEqual([])
  })
  it('fasst Zeilen ohne Schnappschuss nicht an (Altpläne, Sprint)', () => {
    expect(planSessionDosingUpdates([row({ resolved_dosing: null })], args({ e1: 4 }))).toEqual([])
  })
  it('bleibt beim Modus und bei der Rolle aus dem Schnappschuss', () => {
    const reduced = row({ target_sets: 2, resolved_dosing: { ...snapshot, sets: 2, mode: 'reduced' } })
    // 4 Abschlüsse: Stufe 3 → reduced Stufe 2 (4x4) → 3 Sätze
    expect(planSessionDosingUpdates([reduced], args({ e1: 4 }))[0].patch).toMatchObject({ target_sets: 3, target_reps_max: 4 })
    const heavy = row({
      block_type: 'lower_strength', exercise: meta('squat'), target_reps_min: 3, target_reps_max: 5, target_rest_seconds: 180,
      resolved_dosing: { sets: 3, reps_min: 3, reps_max: 5, seconds: null, rest_seconds: 180, stufe: 1, mode: 'normal', role: 'heavy' },
    })
    expect(planSessionDosingUpdates([heavy], args({ e1: 2 }))[0].patch).toMatchObject({ target_sets: 4, target_reps_min: 3 })
  })
  it('Zusatzsätze (extra_sets) bleiben bei der Neu-Auflösung erhalten, gedeckelt', () => {
    const heavy = row({
      block_type: 'lower_strength', exercise: meta('squat'), target_sets: 4, target_reps_min: 3, target_reps_max: 5, target_rest_seconds: 180,
      resolved_dosing: { sets: 4, reps_min: 3, reps_max: 5, seconds: null, rest_seconds: 180, stufe: 1, mode: 'normal', role: 'heavy', extra_sets: 1 },
    })
    // Gleiche Logs: Regel 3 + 1 = 4 → nichts zu tun.
    expect(planSessionDosingUpdates([heavy], args())).toEqual([])
    // Stufe 2: Regel 4 + 1 = 5 (Deckel schwer 5), extra_sets bleibt im Schnappschuss.
    const [u] = planSessionDosingUpdates([heavy], args({ e1: 2 }))
    expect(u.patch).toMatchObject({ target_sets: 5, resolved_dosing: { sets: 5, extra_sets: 1, stufe: 2 } })
  })
  it('Zusatzsätze auf Core/Accessory (Rolle null, Deckel 4) bleiben bei der Neu-Auflösung erhalten', () => {
    const blocks = [{ block_type: 'core', exercises: [llm('plank')] }]
    applyDosingRules(blocks, ctx(), 'normal')
    const snap = (blocks[0].exercises[0] as any).resolved_dosing as DosingSnapshot
    expect(snap.role).toBeNull()
    const sets = withExtraSets(snap.sets, null, 2)
    expect(sets).toBe(Math.min(4, snap.sets + 2))
    const core = row({
      block_type: 'core', exercise: meta('plank', { isometric_type: 'yielding', measurement_type: 'duration' }),
      target_sets: sets, target_reps_min: 0, target_reps_max: 0, target_duration_seconds: snap.seconds, target_rest_seconds: snap.rest_seconds,
      resolved_dosing: { ...snap, sets, extra_sets: 2 },
    })
    expect(planSessionDosingUpdates([core], args())).toEqual([])
    for (const u of planSessionDosingUpdates([core], args({ e1: 4 }))) {
      expect((u.patch as any).resolved_dosing.extra_sets).toBe(2)
      expect((u.patch as any).target_sets).toBeLessThanOrEqual(4)
    }
  })
  it('withExtraSets: schwer max. 5, sonst max. 4, nie unter der Regel', () => {
    expect(withExtraSets(4, 'heavy', 1)).toBe(5)
    expect(withExtraSets(5, 'heavy', 1)).toBe(5)
    expect(withExtraSets(3, 'normal', 1)).toBe(4)
    expect(withExtraSets(4, 'normal', 1)).toBe(4)
    expect(withExtraSets(5, 'normal', 1)).toBe(5)
    expect(withExtraSets(3, 'heavy', 0)).toBe(3)
  })
  it('withExtraSets: max_sets der Übung deckelt die Zusatzsätze (19.12.)', () => {
    expect(withExtraSets(3, null, 1, 3)).toBe(3)
    expect(withExtraSets(3, 'heavy', 2, 4)).toBe(4)
    expect(withExtraSets(2, null, 2, 3)).toBe(3)
    expect(withExtraSets(3, null, 1, null)).toBe(4)
  })
  it('Neu-Auflösung: Zusatzsätze bleiben unter max_sets der Übung', () => {
    const capped = meta('rotational_cable_row', { dosing_override: { max_sets: 3, max_reps: 12 } })
    const core = row({
      block_type: 'core', exercise: capped,
      target_sets: 4, target_reps_min: 8, target_reps_max: 12, target_rest_seconds: 50,
      resolved_dosing: { sets: 4, reps_min: 8, reps_max: 12, seconds: null, rest_seconds: 50, stufe: 1, mode: 'normal', role: null, extra_sets: 1 },
    })
    const [u] = planSessionDosingUpdates([core], args())
    expect((u.patch as any).target_sets).toBe(3)
  })
  it('bleibt im Modus deload: Sätze der Regel (+ Zusatzsätze) halbiert', () => {
    const heavy = row({
      block_type: 'lower_strength', exercise: meta('squat'), target_sets: 2, target_reps_min: 3, target_reps_max: 5, target_rest_seconds: 180,
      resolved_dosing: { sets: 2, reps_min: 3, reps_max: 5, seconds: null, rest_seconds: 180, stufe: 1, mode: 'deload', role: 'heavy' },
    })
    expect(planSessionDosingUpdates([heavy], args())).toEqual([])
    // 2 Abschlüsse: Stufe 2 (4x3-5) → halbiert 2 Sätze, wie zuvor → kein Update.
    expect(planSessionDosingUpdates([heavy], args({ e1: 2 }))).toEqual([])
    // Mit Zusatzsatz aus Woche 3: Stufe 2 (4 + 1) halbiert = 3.
    const extra = row({ ...heavy, resolved_dosing: { ...heavy.resolved_dosing!, extra_sets: 1 } })
    const [x] = planSessionDosingUpdates([extra], args({ e1: 2 }))
    expect(x.patch).toMatchObject({ target_sets: 3, resolved_dosing: { mode: 'deload', sets: 3, extra_sets: 1, stufe: 2 } })
  })
  it('überspringt eine Zeile ohne Regel und meldet sie, statt zu werfen', () => {
    const missing: string[] = []
    const broken = row({ exercise: meta('box_jump') })
    expect(planSessionDosingUpdates([broken], { ...args({ e1: 2 }), onMissingRule: (m) => missing.push(m) })).toEqual([])
    expect(missing[0]).toMatch(/box_jump/)
  })
})

describe('Seed-Migration', () => {
  it('enthält genau die Startwerte aus DOSING_RULE_SEED', () => {
    const sql = ['20261201100100_dosing_rules.sql', '20261203100000_dosing_accessory_optional.sql']
      .map((file) => readFileSync(join(__dirname, '../../../../../../supabase/migrations', file), 'utf8')).join('\n')
    const lines = sql.split('\n').filter((l) => /^ {2}\('/.test(l)).map((l) => l.replace(/::public\.training_focus/, '').replace(/[,;]$/, '').trim())
    const v = (x: unknown) => x === null ? 'null' : typeof x === 'string' ? `'${x}'` : String(x)
    const expected = DOSING_RULE_SEED.map((r) =>
      `(${[r.block_type, r.goal, r.slot, r.stufe, r.unit, r.sets, r.reps_min, r.reps_max, r.seconds, r.rest_seconds].map(v).join(', ')})`)
    expect(lines).toEqual(expected)
  })
})
