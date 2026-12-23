import { describe, it, expect } from 'vitest'
import type { PlannedSessionLike } from '../../v2/build-speed-session'
import { checkPlanProperties, checkPlanWarnings, type PlanChecksContext } from '../plan-checks'

type Session = PlannedSessionLike & { week_index: number }
type RowOver = { slot_key?: string; assigned_pattern?: string | null; pattern_emphasis?: string | null }

const row = (slug: string, i: number, over: RowOver = {}) => ({
  exercise_slug: slug, order_index: i, notes: '', target_sets: 3,
  target_reps_min: 8, target_reps_max: 10, target_duration_seconds: -1, target_distance_meters: -1,
  target_rest_seconds: 90, target_load_type: 'bodyweight' as const, target_load_value: -1,
  selection_reason: 'x', assigned_pattern: null, pattern_emphasis: null, ...over,
})

type BlockSpec = { type: string; rows: ReturnType<typeof row>[] }

function session(week: number, dow: number, blocks: BlockSpec[], over: Partial<Session> = {}): Session {
  return {
    name: 'S', mode_slug: 'full', estimated_duration_minutes: 60, day_of_week: dow, order_index: 0,
    session_type: 'training', description: '', pause_between_sets: 90, week_index: week,
    blocks: blocks.map((b, i) => ({ block_type: b.type, order_index: i, focused_category_slug: 'strength', exercises: b.rows })),
    ...over,
  }
}

/** Ein Trainingstag (Dienstag) je Woche; Woche 1/2 aus Block A, Woche 3/4 aus Block B. */
function dayBlocks(week: number, over: { plyo?: string[]; accessory?: string; heavy?: string; normal?: string } = {}): BlockSpec[] {
  const wb = week <= 2 ? 'A' : 'B'
  const plyo = over.plyo ?? (wb === 'A' ? ['box_jump', 'lateral_bound'] : ['broad_jump', 'skater_hop'])
  return [
    { type: 'warmup', rows: [row('leg_swing', 0, { slot_key: `${wb}:2:warmup:0` })] },
    { type: 'plyo', rows: plyo.map((s, i) => row(s, i, { slot_key: `${wb}:2:plyo:${i}` })) },
    {
      type: 'lower_strength', rows: [
        row(over.heavy ?? 'front_squat', 0, { slot_key: `${wb}:2:lower_strength:0`, assigned_pattern: 'knee_dominant', pattern_emphasis: 'heavy' }),
        row(over.normal ?? (wb === 'A' ? 'romanian_deadlift' : 'hip_thrust'), 1, { slot_key: `${wb}:2:lower_strength:1`, assigned_pattern: 'hinge', pattern_emphasis: 'normal' }),
      ],
    },
    { type: 'accessory', rows: [row(over.accessory ?? (wb === 'A' ? 'nordic_curl' : 'copenhagen_plank'), 0, { slot_key: `${wb}:2:accessory:0` })] },
    { type: 'cooldown', rows: [row('couch_stretch', 0, { slot_key: `${wb}:2:cooldown:0` })] },
  ]
}

function cleanPlan(): Session[] {
  return [1, 2, 3, 4].flatMap((w) => [
    session(w, 2, dayBlocks(w)),
    // Zweiter Trainingstag ohne schweren Slot, mit eigener Auswahl.
    session(w, 5, [{ type: 'core', rows: [row(w <= 2 ? 'pallof_press' : 'side_plank', 0, { slot_key: `${w <= 2 ? 'A' : 'B'}:5:core:0` })] }]),
  ])
}

const ctx: PlanChecksContext = {
  quotaKeysWithCandidates: ['power_type:plyometric', 'power_type:ballistic', 'accessory_focus:hamstring', 'core_plane:transverse'],
  keysBySlug: {
    box_jump: ['power_type:plyometric'], broad_jump: ['power_type:plyometric'],
    lateral_bound: ['power_type:ballistic'], skater_hop: ['power_type:plyometric'],
    nordic_curl: ['accessory_focus:hamstring'], copenhagen_plank: ['accessory_focus:leiste'],
    pallof_press: ['core_plane:transverse'], side_plank: ['core_plane:frontal'],
  },
  requiredSlotKeys: ['A:2:plyo:0', 'A:2:plyo:1', 'A:2:lower_strength:0', 'A:2:lower_strength:1', 'A:2:accessory:0', 'A:5:core:0',
    'B:2:plyo:0', 'B:2:plyo:1', 'B:2:lower_strength:0', 'B:2:lower_strength:1', 'B:2:accessory:0', 'B:5:core:0'],
}

describe('checkPlanProperties', () => {
  it('sauberer Plan → keine Verstöße', () => {
    expect(checkPlanProperties(cleanPlan(), ctx)).toEqual([])
  })

  it('leerer Pflicht-Slot: Slot-Schlüssel fehlt in der Woche', () => {
    const plan = cleanPlan()
    // Woche 3: zweiter Plyo-Slot leer (nur noch einer da).
    plan[4] = session(3, 2, dayBlocks(3, { plyo: ['broad_jump'] }))
    plan[6] = session(4, 2, dayBlocks(4, { plyo: ['broad_jump'] }))
    const v = checkPlanProperties(plan, ctx)
    expect(v.some((m) => m.includes('B:2:plyo:1') && m.includes('Woche 3'))).toBe(true)
  })

  it('leerer Pflicht-Slot: Block mangels Übung gedroppt (coverage)', () => {
    const plan = cleanPlan()
    plan[1] = { ...plan[1], dropped_blocks: [{ block_type: 'sprint', reason: 'coverage' }] }
    const v = checkPlanProperties(plan, ctx)
    expect(v.some((m) => m.includes('Woche 1') && m.includes('sprint'))).toBe(true)
  })

  it('leerer Pflicht-Slot: Block ohne Übungen', () => {
    const plan = cleanPlan()
    plan[1] = session(1, 5, [{ type: 'core', rows: [] }])
    const v = checkPlanProperties(plan, { ...ctx, requiredSlotKeys: undefined })
    expect(v.some((m) => m.includes('Woche 1') && m.includes('core'))).toBe(true)
  })

  it('Schlüssel mit Gewicht ≥ 1 und Kandidaten kommt nicht vor', () => {
    const v = checkPlanProperties(cleanPlan(), { ...ctx, quotaKeysWithCandidates: [...ctx.quotaKeysWithCandidates, 'accessory_focus:nacken'] })
    expect(v).toEqual([expect.stringContaining('accessory_focus:nacken')])
  })

  it('power_type zählt im Block plyo; plyo_direction ist nur weich und an den Zeilen nicht prüfbar', () => {
    const noBallistic = cleanPlan().map((s) => ({
      ...s,
      blocks: s.blocks.map((b) => (b.block_type === 'plyo' ? { ...b, exercises: b.exercises.filter((e) => e.exercise_slug !== 'lateral_bound') } : b)),
    }))
    expect(checkPlanProperties(noBallistic, { ...ctx, requiredSlotKeys: undefined }))
      .toEqual(['Schlüssel power_type:ballistic kommt im Plan nicht vor'])
    expect(checkPlanProperties(cleanPlan(), { ...ctx, quotaKeysWithCandidates: ['plyo_direction:vertical'] }))
      .toEqual(['Schlüssel plyo_direction:vertical: Dimension nicht an den Zeilen prüfbar'])
  })

  it('Schlüssel zählt nur im passenden Block', () => {
    // pallof_press trägt core_plane:transverse — im Accessory-Block zählt das nicht.
    const plan = cleanPlan().map((s) => (s.day_of_week === 5 ? session(s.week_index, 5, [{ type: 'accessory', rows: [row('pallof_press', 0)] }]) : s))
    const v = checkPlanProperties(plan, { ...ctx, requiredSlotKeys: undefined })
    expect(v.some((m) => m.includes('core_plane:transverse'))).toBe(true)
  })

  it('Übung doppelt in einer Wochenvorlage', () => {
    const plan = cleanPlan()
    plan[1] = session(1, 5, [{ type: 'core', rows: [row('nordic_curl', 0, { slot_key: 'A:5:core:0' })] }])
    const v = checkPlanProperties(plan, { ...ctx, quotaKeysWithCandidates: [] })
    expect(v).toEqual([expect.stringMatching(/Woche 1.*nordic_curl/)])
  })

  it('schwerer Slot an mehreren Tagen ist keine Doppelung; Rahmen zählt nicht', () => {
    const plan = cleanPlan().map((s) => (s.day_of_week === 5
      ? session(s.week_index, 5, [
        { type: 'warmup', rows: [row('leg_swing', 0)] },
        { type: 'core', rows: [row(s.week_index <= 2 ? 'pallof_press' : 'side_plank', 0, { slot_key: `${s.week_index <= 2 ? 'A' : 'B'}:5:core:0` })] },
        { type: 'lower_strength', rows: [row('front_squat', 0, { assigned_pattern: 'knee_dominant', pattern_emphasis: 'heavy' })] },
      ])
      : s))
    expect(checkPlanProperties(plan, ctx)).toEqual([])
  })

  it('schwerer Slot wechselt zwischen den Wochen', () => {
    const plan = cleanPlan()
    plan[4] = session(3, 2, dayBlocks(3, { heavy: 'back_squat' }))
    plan[6] = session(4, 2, dayBlocks(4, { heavy: 'back_squat' }))
    const v = checkPlanProperties(plan, ctx)
    expect(v).toEqual([expect.stringMatching(/[Ss]chwer.*knee_dominant.*front_squat.*back_squat/)])
  })

  it('Woche 4 ≠ Woche 3 bei den Slugs', () => {
    const plan = cleanPlan()
    plan[6] = session(4, 2, dayBlocks(4, { accessory: 'nordic_curl' }))
    const v = checkPlanProperties(plan, ctx)
    expect(v).toEqual([expect.stringMatching(/Woche 4.*Woche 3.*Dienstag|Woche 4.*Tag 2/)])
  })

  it('Woche 4 muss Woche 3 vollständig übernehmen (18.12.): eine fehlende Übung ist ein Verstoß', () => {
    const plan = cleanPlan()
    const w4 = plan[6]
    plan[6] = { ...w4, blocks: w4.blocks.map((b, i) => (i === w4.blocks.length - 1 ? { ...b, exercises: b.exercises.slice(0, -1) } : b)) }
    expect(checkPlanProperties(plan, ctx).filter((m) => m.includes('Woche 4'))).toHaveLength(1)
  })

  it('erlaubte Wiederholung: Pool erschöpft laut Note für genau Slug und Tag', () => {
    const plan = cleanPlan()
    plan[1] = session(1, 5, [{ type: 'core', rows: [row('nordic_curl', 0, { slot_key: 'A:5:core:0' })] }])
    const noCtx = { ...ctx, quotaKeysWithCandidates: [] }
    expect(checkPlanProperties(plan, { ...noCtx, allowedRepeats: [{ slug: 'nordic_curl', dayOfWeek: 5 }] })).toEqual([])
    // Note für einen anderen Tag oder Slug erlaubt nichts.
    expect(checkPlanProperties(plan, { ...noCtx, allowedRepeats: [{ slug: 'nordic_curl', dayOfWeek: 2 }] }))
      .toEqual([expect.stringMatching(/Woche 1.*nordic_curl doppelt/)])
    expect(checkPlanProperties(plan, { ...noCtx, allowedRepeats: [{ slug: 'box_jump', dayOfWeek: 5 }] }))
      .toEqual([expect.stringMatching(/Woche 1.*nordic_curl doppelt/)])
  })

  it('zweimal am selben Tag bleibt Verstoß, auch mit Note', () => {
    const plan = cleanPlan()
    plan[0] = session(1, 2, dayBlocks(1, { plyo: ['box_jump', 'box_jump'] }))
    const v = checkPlanProperties(plan, { ...ctx, quotaKeysWithCandidates: [], allowedRepeats: [{ slug: 'box_jump', dayOfWeek: 2 }] })
    expect(v).toEqual([expect.stringMatching(/Woche 1.*box_jump doppelt am selben Tag/)])
  })

  it('gestrichener Slot (Muster ohne Kandidaten) ist kein Pflicht-Slot', () => {
    const plan = cleanPlan().map((s) => (s.day_of_week === 5
      ? { ...s, dropped_blocks: [{ block_type: 'upper_strength', reason: 'coverage' as const }] }
      : s))
    const withPull = { ...ctx, requiredSlotKeys: [...ctx.requiredSlotKeys!, 'A:5:upper_strength:0', 'B:5:upper_strength:0'] }
    // Ohne Streichung: Slot leer und Block gedroppt.
    expect(checkPlanProperties(plan, withPull).length).toBeGreaterThan(0)
    // Gestrichen: kein Verstoß.
    expect(checkPlanProperties(plan, { ...withPull, strickenSlotKeys: ['A:5:upper_strength:0', 'B:5:upper_strength:0'] })).toEqual([])
    // Nur ein Teil des Blocks gestrichen: der gedroppte Block bleibt ein Verstoß.
    const partial = { ...withPull, requiredSlotKeys: [...withPull.requiredSlotKeys, 'A:5:upper_strength:1'], strickenSlotKeys: ['A:5:upper_strength:0', 'B:5:upper_strength:0'] }
    const v = checkPlanProperties(plan, partial)
    expect(v.some((m) => m.includes('A:5:upper_strength:1'))).toBe(true)
    expect(v.some((m) => m.includes('Woche 1') && m.includes('upper_strength ohne Übung gedroppt'))).toBe(true)
    expect(v.some((m) => m.includes('Woche 3') && m.includes('gedroppt'))).toBe(false)
  })

  it('Woche 4: Session fehlt gegenüber Woche 3', () => {
    const plan = cleanPlan().filter((s) => !(s.week_index === 4 && s.day_of_week === 5))
    const v = checkPlanProperties(plan, ctx)
    expect(v.some((m) => m.includes('Woche 4'))).toBe(true)
  })
  it('Unterkörper-Kraft ohne Hinge im Plan', () => {
    const plan = cleanPlan().map((s) => ({
      ...s, blocks: s.blocks.map((b) => b.block_type !== 'lower_strength' ? b
        : { ...b, exercises: b.exercises.map((e) => ({ ...e, assigned_pattern: 'knee_dominant' })) }),
    }))
    expect(checkPlanProperties(plan, ctx)).toContain('Unterkörper-Kraft ohne hinge im Plan')
    // Muster am Tag ohne Kandidaten (gestrichen): entschuldigt.
    expect(checkPlanProperties(plan, { ...ctx, strickenSlotKeys: ['A:2:lower_strength:1'] })
      .some((m) => m.startsWith('Unterkörper-Kraft'))).toBe(false)
  })
  it('leichte Ergänzung (ohne assigned_pattern) zählt mit dem Muster der Übung (23.12.)', () => {
    const plan = cleanPlan().map((s) => ({
      ...s, blocks: s.blocks.map((b) => b.block_type !== 'lower_strength' ? b
        : { ...b, exercises: [
          ...b.exercises.map((e) => ({ ...e, assigned_pattern: 'knee_dominant' })),
          { ...b.exercises[0], exercise_slug: 'light_rdl', assigned_pattern: null, pattern_emphasis: null },
        ] }),
    }))
    expect(checkPlanProperties(plan, { ...ctx, strengthPatternBySlug: { light_rdl: 'hinge' } })
      .some((m) => m.startsWith('Unterkörper-Kraft'))).toBe(false)
    // Ohne Muster der Übung: weiter ein Verstoß.
    expect(checkPlanProperties(plan, ctx)).toContain('Unterkörper-Kraft ohne hinge im Plan')
  })
})

describe('checkPlanWarnings (18.12.)', () => {
  const meta = {
    back_squat: { strength_pattern: 'knee_dominant', laterality: 'bilateral', power_type: null },
    split_squat: { strength_pattern: 'knee_dominant', laterality: 'unilateral', power_type: null },
    rdl: { strength_pattern: 'hinge', laterality: 'bilateral', power_type: null },
    sl_rdl: { strength_pattern: 'hinge', laterality: 'unilateral', power_type: null },
    kb_swing: { strength_pattern: 'hinge', laterality: 'bilateral', power_type: 'ballistic' },
    bench: { strength_pattern: 'push_horizontal', laterality: 'bilateral', power_type: null },
    ohp: { strength_pattern: 'push_vertical', laterality: 'bilateral', power_type: null },
    row: { strength_pattern: 'pull_horizontal', laterality: 'bilateral', power_type: null },
    pull_up: { strength_pattern: 'pull_vertical', laterality: 'bilateral', power_type: null },
  }
  const ctx = (over: Partial<Parameters<typeof checkPlanWarnings>[1]> = {}) => ({
    targetMinutesByDay: { 2: 60 }, beginner: false, pullRatioMin: 1, metaBySlug: meta, ...over,
  })
  const strengthDay = (week: number, lower: string[], upper: string[], filler = 4) => session(week, 2, [
    { type: 'warmup', rows: [row('leg_swing', 0)] },
    { type: 'lower_strength', rows: lower.map((s, i) => row(s, i, { pattern_emphasis: 'normal' })) },
    { type: 'upper_strength', rows: upper.map((s, i) => row(s, i, { pattern_emphasis: 'normal' })) },
    { type: 'core', rows: Array.from({ length: filler }, (_, i) => row(`core_${i}`, i)) },
    { type: 'cooldown', rows: [row('couch_stretch', 0)] },
  ])
  const full = (week: number) => strengthDay(week, ['back_squat', 'split_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 0)

  it('ausgewogene Woche: keine Warnung', () => {
    expect(checkPlanWarnings([full(1), full(3)], ctx())).toEqual([])
  })
  it('Übungszahl außerhalb der Spanne', () => {
    const w = checkPlanWarnings([strengthDay(1, ['back_squat', 'split_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 4)], ctx())
    expect(w).toContain('Woche 1, Dienstag: 12 Übungen im Hauptteil, Ziel 8–10')
  })
  it('Drücken:Ziehen unter dem Minimum und fehlendes Oberkörper-Muster ab 60 min', () => {
    const w = checkPlanWarnings([strengthDay(1, ['back_squat', 'split_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row'], 1)], ctx({ pullRatioMin: 1.5 }))
    expect(w).toContain('Woche 1: Drücken:Ziehen 2:1, Ziehen unter 1,5×')
    expect(w).toContain('Woche 1: Oberkörper-Muster fehlt: pull_vertical')
  })
  it('Knie:Hinge außerhalb 0,8–1,25 und fehlende Unterkörper-Kombination; Swings zählen nicht', () => {
    const w = checkPlanWarnings([strengthDay(1, ['back_squat', 'split_squat', 'back_squat', 'rdl', 'kb_swing'], ['bench', 'ohp', 'row', 'pull_up'], 0)], ctx())
    expect(w).toContain('Woche 1: Knie:Hinge 3:1 außerhalb 0,8–1,25')
    expect(w).toContain('Unterkörper-Muster fehlt in Woche 1: Hinge einbeinig')
  })
  it('Unterkörper-Muster: nur melden, wenn es in Block A UND B fehlt', () => {
    const w1 = strengthDay(1, ['back_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 1)
    const w3 = strengthDay(3, ['split_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 1)
    expect(checkPlanWarnings([w1, w3], ctx()).filter((x) => x.includes('Unterkörper-Muster'))).toEqual([])
    const w3b = strengthDay(3, ['back_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 1)
    expect(checkPlanWarnings([w1, w3b], ctx()).filter((x) => x.includes('Unterkörper-Muster'))).toEqual(['Unterkörper-Muster fehlt in Woche 1 und 3: Knie einbeinig'])
  })
  it('Knie:Hinge 3:2 bei fünf Plätzen ist so ausgeglichen wie möglich: keine Warnung', () => {
    const w = checkPlanWarnings([strengthDay(1, ['back_squat', 'split_squat', 'back_squat', 'rdl', 'sl_rdl'], ['bench', 'ohp', 'row', 'pull_up'], 0)], ctx())
    expect(w.filter((x) => x.includes('Knie:Hinge'))).toEqual([])
  })
  it('unter 60 min keine Muster-Pflicht; Einsteiger mit 3–5 Wdh.', () => {
    const s = strengthDay(1, ['back_squat', 'rdl'], ['bench', 'row'], 2)
    s.blocks[1].exercises[0].target_reps_min = 3
    s.blocks[1].exercises[0].target_reps_max = 5
    const w = checkPlanWarnings([s], ctx({ targetMinutesByDay: { 2: 45 }, beginner: true }))
    expect(w).toEqual(['Woche 1, Dienstag: Einsteiger mit 3–5 Wdh. (back_squat)'])
  })
  it('MD-1: keine Mindestzahl an Übungen (nur Oberkörper leicht + Core)', () => {
    const s = strengthDay(1, [], ['bench', 'row'], 1)
    expect(checkPlanWarnings([s], ctx()).some((x) => x.includes('Übungen im Hauptteil'))).toBe(true)
    expect(checkPlanWarnings([s], ctx({ dayBeforeGameDays: [2] })).some((x) => x.includes('Übungen im Hauptteil'))).toBe(false)
  })
})
