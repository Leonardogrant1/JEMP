import { MATCH_PREP_DESCRIPTION } from '../../v2/session-title'
import { describe, it, expect } from 'vitest'
import type { FinalWorkout, PlacedDay, PlannedWorkoutBlock, WeekLayout } from '../../week-layout'
import type { PlannedSessionLike } from '../../v2/build-speed-session'
import { planSessionDosingUpdates, type DosingContext, type SessionDosingRow } from '../../v2/apply-dosing'
import { deloadSets } from '../../v2/dosing'
import { DOSING_RULE_SEED } from '../../v2/dosing-rules-seed'
import { deloadLoad, planSessionLoadUpdates, type LoadSnapshot, type SessionLoadRow } from '../../v2/load'
import { assemblePlan, bodyweightMainSlugs, dosingModeForWeek, frameKey, WARMUP_PULSE_SECONDS, type AssembleContext } from '../assemble'
import { buildFrame } from '../frame'
import { selectPlan } from '../select'
import { buildSlots } from '../slots'
import type { DayFill } from '../fill'
import type { Selection, Slot, V3Exercise, WeekBlock } from '../types'
import { ex } from './helpers'

const day = (dow: number, over: Partial<PlacedDay> = {}): PlacedDay => ({
  day_of_week: dow, session_type: 'training', minutes: 60, dose: 'normal',
  carries_sprint_block: false, carries_conditioning_finisher: false, heavy_lower: false,
  suppress_micro_dose: false, ...over,
})

const blk = (block_type: string, over: Partial<PlannedWorkoutBlock> = {}): PlannedWorkoutBlock =>
  ({ block_type, variant: null, emphasis: 'normal', ...over } as PlannedWorkoutBlock)

const workout = (dow: number, blocks: PlannedWorkoutBlock[]): FinalWorkout =>
  ({ day_of_week: dow, blocks, dropped: [], estimated_minutes: 60 })

/** 3 Trainingstage + 1 Speed-Tag (Prebuilt). */
function layoutOf(over: { coreOnDay1?: boolean; sprintOnDay5?: boolean; finisherOnDay3?: boolean } = {}): WeekLayout {
  const days = [
    day(1), day(2, { session_type: 'speed' }), day(3, { carries_conditioning_finisher: over.finisherOnDay3 ?? false }),
    day(5, { carries_sprint_block: over.sprintOnDay5 ?? false }),
  ]
  const workouts = [
    workout(1, [
      blk('warmup'),
      blk('lower_strength', { emphasis: 'heavy', patterns: [{ pattern: 'knee_dominant', emphasis: 'heavy' }, { pattern: 'hinge', emphasis: 'normal' }] }),
      blk('upper_strength', { patterns: [{ pattern: 'push_horizontal', emphasis: 'normal' }] }),
      ...(over.coreOnDay1 ? [blk('core')] : []),
      blk('cooldown'),
    ]),
    workout(3, [
      blk('warmup'),
      blk('plyo', { variant: 'lower' }),
      blk('upper_strength', { emphasis: 'heavy', patterns: [{ pattern: 'push_vertical', emphasis: 'heavy' }, { pattern: 'pull_horizontal', emphasis: 'normal' }] }),
      blk('cooldown'),
    ]),
    workout(5, [
      blk('warmup'),
      blk('lower_strength', { emphasis: 'heavy', patterns: [{ pattern: 'knee_dominant', emphasis: 'heavy' }] }),
      blk('accessory', { emphasis: 'light' }),
      blk('cooldown'),
    ]),
  ]
  return { placement: { days, carrier: 'integrated', notes: [] }, workouts, carrier: 'integrated', notes: [] }
}

const region = (r: string) => [{ region: r, role: 'primary' }]
const many = (n: number, make: (i: number) => V3Exercise): V3Exercise[] => Array.from({ length: n }, (_, i) => make(i))
const kraft = (slug: string, pattern: string, over: Partial<V3Exercise> = {}) =>
  ex({ slug, roles: ['kraft'], strength_pattern: pattern, load_class: 2, ...over })

/** Großer Pool: je Muster 6 Übungen (davon 3 heavy_ok), Plyo, Accessory, Rahmen. */
function bigPool(): V3Exercise[] {
  const patterns = ['knee_dominant', 'hinge', 'push_horizontal', 'push_vertical', 'pull_horizontal']
  return [
    ...patterns.flatMap((p) => many(6, (i) => kraft(`${p}_${i}`, p, { heavy_ok: i < 3, load_class: i < 3 ? 3 : 2 }))),
    ...many(6, (i) => ex({ slug: `jump_${i}`, roles: ['plyo'], category_slug: 'lower_body_plyometrics', plyo_slot: 'explosive' })),
    ...many(4, (i) => ex({ slug: `acc_${i}`, roles: ['accessory'], category_slug: 'strength' })),
    ...many(8, (i) => ex({ slug: `mob_${i}`, category_slug: 'mobility', roles: ['warmup_mobility'], regions: region('hip') })),
    ...many(3, (i) => ex({ slug: `akt_${i}`, roles: ['aktivierung'], regions: region(i === 0 ? 'shoulder' : 'glute') })),
    ...many(6, (i) => ex({ slug: `cool_${i}`, category_slug: 'mobility', roles: ['cooldown'], regions: region('hip'), measurement_type: 'duration', mobility_type: 'static' })),
    ...many(2, (i) => ex({ slug: `sprint_${i}`, roles: ['sprint'], category_slug: 'sprints', measurement_type: 'distance', sprint_type: 'acceleration' })),
  ]
}

const speedSession = (sets: number): PlannedSessionLike => ({
  name: 'Sprint-Einheit', mode_slug: 'full', estimated_duration_minutes: 40, day_of_week: 2, order_index: 0,
  session_type: 'speed', description: '', pause_between_sets: 120,
  blocks: [{ block_type: 'sprint', order_index: 0, focused_category_slug: 'sprints', exercises: [{
    exercise_slug: 'sprint_0', order_index: 0, notes: '', target_sets: sets, target_reps_min: -1, target_reps_max: -1,
    target_duration_seconds: -1, target_distance_meters: 20, target_rest_seconds: 150,
    target_load_type: 'bodyweight', target_load_value: -1,
  }] }],
})

function ctxFor(pool: V3Exercise[]): AssembleContext {
  const dosing: DosingContext = {
    goal: 'strength', rules: DOSING_RULE_SEED,
    // Stufe 3 überall: schwer 4 Sätze, normal 3 Sätze.
    completedBySlug: Object.fromEntries(pool.map((e) => [e.slug, 4])),
    exercises: Object.fromEntries(pool.map((e) => [e.slug, {
      slug: e.slug, measurement_type: e.measurement_type, laterality: e.laterality, plyo_slot: e.plyo_slot ?? null,
      isometric_type: e.isometric_type ?? null, dosing_override: e.dosing_override ?? null,
    }])),
  }
  const kraftSlugs = pool.filter((e) => e.roles.includes('kraft')).map((e) => e.slug)
  return {
    dosing,
    loads: {
      bodyweightKg: 80,
      exercises: Object.fromEntries(kraftSlugs.map((s, i) => [s, { lastSet: { weight: 40 + i * 5, reps: 5 } }])),
    },
    measurementBySlug: Object.fromEntries(pool.map((e) => [e.slug, e.measurement_type ?? 'reps'])),
    bodyweightOnlySlugs: new Set(pool.filter((e) => !e.roles.includes('kraft')).map((e) => e.slug)),
    lightOnlySlugs: new Set(),
    mobilityMeta: Object.fromEntries(pool.filter((e) => e.mobility_type).map((e) => [e.slug, { type: e.mobility_type as 'static', shoulder: false }])),
    finisherPool: ['bike_sprint', 'burpee', 'rower_sprint'],
    finisherFormat: 'intensive',
    planCount: 3,
  }
}

function run(layout: WeekLayout, pool: V3Exercise[], ctx = ctxFor(pool), extras: Slot[] = [], fills?: Map<string, DayFill>) {
  const slots = [...buildSlots(layout), ...extras]
  const { selections } = selectPlan({
    slots, quotaBySlot: new Map(), fallbackOrder: () => [], poolForDay: () => pool,
    planeTargetBySlot: new Map(), userId: 'u1', planCount: 3, previous: null,
  })
  const frames = new Map<string, { warmup: Selection[]; cooldown: Selection[] }>()
  for (const weekBlock of ['A', 'B'] as WeekBlock[]) {
    for (const w of layout.workouts) {
      const d = layout.placement.days.find((x) => x.day_of_week === w.day_of_week)!
      frames.set(frameKey(weekBlock, w.day_of_week), buildFrame({
        workout: w, day: d, weekBlock, pool, usedInA: new Set(), seed: { userId: 'u1', planCount: 3 }, codNarrow: false, ladderDay: false,
      }))
    }
  }
  const prebuilt = { A: [speedSession(7)], B: [speedSession(7)] }
  const input = { layout, selections, frames, prebuilt, ctx, fills }
  const snapshot = JSON.stringify({ selections, frames: [...frames], prebuilt })
  const result = assemblePlan(input)
  return { ...result, selections, unchanged: () => JSON.stringify({ selections, frames: [...frames], prebuilt }) === snapshot }
}

type Ex = PlannedSessionLike['blocks'][number]['exercises'][number] & Record<string, any>
const training = (sessions: Array<PlannedSessionLike & { week_index: number }>, week: number) =>
  sessions.filter((s) => s.session_type === 'training' && s.week_index === week).sort((a, b) => a.day_of_week - b.day_of_week)
const rows = (s: PlannedSessionLike): Array<Ex & { block_type: string }> =>
  s.blocks.flatMap((b) => b.exercises.map((e) => ({ ...(e as Ex), block_type: b.block_type })))
const slugsOf = (sessions: PlannedSessionLike[]) => sessions.map((s) => rows(s).map((e) => `${e.block_type}:${e.exercise_slug}`))

describe('dosingModeForWeek', () => {
  it('Woche 4 deload, sonst wie dosingModeFor', () => {
    expect(dosingModeForWeek(day(1), 4)).toBe('deload')
    expect(dosingModeForWeek(day(1, { dose: 'maintenance' }), 4)).toBe('deload')
    expect(dosingModeForWeek(day(1), 1)).toBe('normal')
    expect(dosingModeForWeek(day(1, { dose: 'maintenance' }), 3)).toBe('reduced')
  })
})

describe('assemblePlan', () => {
  const pool = bigPool()

  it('3 Trainingstage → 12 Trainings-Sessions mit week_index 1..4, Prebuilt je Woche', () => {
    const { sessions } = run(layoutOf(), pool)
    for (const w of [1, 2, 3, 4]) {
      expect(training(sessions, w).map((s) => s.day_of_week)).toEqual([1, 3, 5])
      expect(sessions.filter((s) => s.session_type === 'speed' && s.week_index === w)).toHaveLength(1)
    }
    expect(sessions.filter((s) => s.session_type === 'training')).toHaveLength(12)
  })

  it('Woche 1 = Woche 2, Woche 3 ≠ Woche 1 bei großem Pool', () => {
    const { sessions } = run(layoutOf(), pool)
    const w1 = training(sessions, 1)
    expect(training(sessions, 2).map(({ week_index: _, ...s }) => s)).toEqual(w1.map(({ week_index: _, ...s }) => s))
    const normal = (w: number) => training(sessions, w).flatMap(rows)
      .filter((e) => e.slot_key && e.pattern_emphasis !== 'heavy' && !['warmup', 'cooldown'].includes(e.block_type))
      .map((e) => e.exercise_slug)
    expect(normal(1).length).toBeGreaterThan(0)
    expect(normal(3)).not.toEqual(normal(1))
    // Woche 3 kommt aus B
    expect(training(sessions, 3).flatMap(rows).filter((e) => e.slot_key).every((e) => e.slot_key.startsWith('B:'))).toBe(true)
    expect(w1.flatMap(rows).filter((e) => e.slot_key).every((e) => e.slot_key.startsWith('A:'))).toBe(true)
  })

  it('Woche 4: Slugs wie Woche 3, Modus deload, Sätze deloadSets, kg deloadLoad', () => {
    const { sessions } = run(layoutOf(), pool)
    const w3 = training(sessions, 3)
    const w4 = training(sessions, 4)
    expect(slugsOf(w4)).toEqual(slugsOf(w3))
    let ruleDosed = 0
    let kg = 0
    w3.forEach((s3, i) => {
      const r3 = rows(s3)
      const r4 = rows(w4[i])
      r4.forEach((e4, j) => {
        const e3 = r3[j]
        if (e4.resolved_dosing) {
          ruleDosed++
          expect(e4.resolved_dosing.mode).toBe('deload')
          expect(e4.target_sets).toBe(deloadSets(e3.target_sets))
          // Wdh., Sekunden und Pausen bleiben
          expect(e4.target_reps_max).toBe(e3.target_reps_max)
          expect(e4.target_rest_seconds).toBe(e3.target_rest_seconds)
        }
        if (e3.resolved_load?.type === 'kg') {
          kg++
          const expected = deloadLoad(e3.resolved_load as LoadSnapshot)
          expect(e4.resolved_load).toEqual(expected)
          expect(e4.target_load_type).toBe('kg')
          expect(e4.target_load_value).toBe(expected.value)
        }
      })
    })
    expect(ruleDosed).toBeGreaterThan(10)
    expect(kg).toBeGreaterThan(3)
    // Ein schwerer Slot mit 4 Sätzen (Stufe 3) → halbiert 2 im Deload (18.12.)
    const heavy3 = w3.flatMap(rows).find((e) => e.pattern_emphasis === 'heavy')!
    expect(heavy3.target_sets).toBe(4)
    expect(w4.flatMap(rows).find((e) => e.pattern_emphasis === 'heavy')!.target_sets).toBe(2)
    // Woche 1–3 regel-dosiert ohne deload
    for (const w of [1, 2, 3]) {
      expect(training(sessions, w).flatMap(rows).every((e) => !e.resolved_dosing || e.resolved_dosing.mode === 'normal')).toBe(true)
    }
    // Prebuilt Woche 4 über deloadPrebuilt
    const speed = (w: number) => sessions.find((s) => s.session_type === 'speed' && s.week_index === w)!
    expect(speed(3).blocks[0].exercises[0].target_sets).toBe(7)
    expect(speed(4).blocks[0].exercises[0].target_sets).toBe(deloadSets(7))
  })

  it('schwerer Slot in allen 4 Wochen gleich, leichter Slot ohne assigned_pattern', () => {
    const { sessions } = run(layoutOf(), pool)
    const heavyBy = (w: number) => training(sessions, w).map((s) => rows(s)
      .filter((e) => e.pattern_emphasis === 'heavy').map((e) => `${e.assigned_pattern}:${e.exercise_slug}`))
    expect(heavyBy(1).flat().length).toBe(3)
    for (const w of [2, 3, 4]) expect(heavyBy(w)).toEqual(heavyBy(1))
    // Muster an Tag 1 und Tag 5 identisch (einmal je Muster)
    expect(heavyBy(1)[0][0]).toBe(heavyBy(1)[2][0])
    for (const s of training(sessions, 1)) {
      for (const e of rows(s).filter((r) => r.pattern_emphasis === 'normal')) expect(e.assigned_pattern).toBeTruthy()
    }
  })

  it('Auffüllen: leichter Slot (DB-Check null), +1 Satz mit extra_sets, ergänzter Block; Deload ohne alles', () => {
    const layout = layoutOf()
    const extra = (weekBlock: WeekBlock, spec: Omit<Slot, 'key' | 'weekBlock' | 'dayOfWeek' | 'extra'>): Slot =>
      ({ ...spec, key: `${weekBlock}:1:${spec.blockType}:${spec.index}`, weekBlock, dayOfWeek: 1, extra: true })
    const extras = (['A', 'B'] as WeekBlock[]).flatMap((wb) => [
      extra(wb, { role: 'kraft', blockType: 'lower_strength', pattern: 'knee_dominant', emphasis: 'light', index: 2 }),
      extra(wb, { role: 'accessory', blockType: 'accessory', index: 0 }),
    ])
    const fills = new Map<string, DayFill>((['A', 'B'] as WeekBlock[]).map((wb) => [frameKey(wb, 1), {
      extraSlots: extras.filter((x) => x.weekBlock === wb), setBonus: 1, extraCooldown: 0, finisher: false,
      addedBlocks: [{ block_type: 'accessory', variant: null }],
    }]))
    const { sessions } = run(layout, pool, ctxFor(pool), extras, fills)
    const strengthRows = (s: PlannedSessionLike) => s.blocks
      .filter((b) => b.block_type === 'lower_strength' || b.block_type === 'upper_strength')
      .flatMap((b) => b.exercises as any[])
    const w1 = training(sessions, 1)[0]
    for (const e of strengthRows(w1)) expect([null, 'heavy', 'normal']).toContain(e.pattern_emphasis)
    const light = strengthRows(w1).find((e) => e.assigned_pattern === null)!
    expect(light.resolved_dosing.role).toBe('light')
    expect(light.slot_key).toBe('A:1:lower_strength:2')
    expect(light.selection_reason).toContain('leichte Ergänzung')
    // +1 Satz auf die Hauptübungen, im Schnappschuss als extra_sets.
    const heavy = strengthRows(w1).find((e) => e.pattern_emphasis === 'heavy')!
    expect(heavy.resolved_dosing.extra_sets).toBe(1)
    expect(heavy.target_sets).toBe(heavy.resolved_dosing.sets)
    expect(light.resolved_dosing.extra_sets).toBeUndefined()
    // Ergänzter Block vor dem Cool-down.
    expect(w1.blocks.map((b) => b.block_type)).toEqual(['warmup', 'lower_strength', 'upper_strength', 'accessory', 'cooldown'])
    // Deload (18.12.): Woche 3 vollständig — Ergänzungen, ergänzter Block und
    // Zusatzsätze bleiben, alle Sätze halbiert (aufgerundet, min. 1).
    const w3 = training(sessions, 3)[0]
    const w4 = training(sessions, 4)[0]
    expect(w4.blocks.map((b) => b.block_type)).toEqual(w3.blocks.map((b) => b.block_type))
    const all = (x: PlannedSessionLike) => x.blocks.filter((b) => b.block_type !== 'warmup' && b.block_type !== 'cooldown').flatMap((b) => b.exercises as any[])
    all(w4).forEach((e4, i) => {
      const e3 = all(w3)[i]
      expect(e4.exercise_slug).toBe(e3.exercise_slug)
      expect(e4.target_sets).toBe(deloadSets(e3.target_sets))
      if (e4.resolved_dosing) expect(e4.resolved_dosing.sets).toBe(e4.target_sets)
    })
    expect(strengthRows(w4).find((e) => e.pattern_emphasis === 'heavy')!.resolved_dosing.extra_sets).toBe(1)
    expect(w4.estimated_duration_minutes).toBeLessThan(w3.estimated_duration_minutes)
  })

  it('Zeitschätzung aus den Zeilen statt der Block-Pauschale', () => {
    const { sessions } = run(layoutOf(), pool)
    const w1 = training(sessions, 1)
    // Die Pauschale stand für jeden Tag auf 60 (workout.estimated_minutes).
    expect(w1.map((s) => s.estimated_duration_minutes).every((m) => m > 0 && m !== 60)).toBe(true)
  })

  it('selection_reason, slot_key, assigned_pattern, pattern_emphasis an jeder Übung außerhalb des Prebuilt', () => {
    const { sessions } = run(layoutOf({ sprintOnDay5: true, finisherOnDay3: true }), pool)
    for (const s of sessions.filter((x) => x.session_type === 'training')) {
      for (const e of rows(s)) {
        expect(e.selection_reason, `${s.day_of_week}/${e.exercise_slug}`).toBeTruthy()
        expect(e.slot_key).toBeTruthy()
        expect(e).toHaveProperty('assigned_pattern')
        expect(e).toHaveProperty('pattern_emphasis')
      }
    }
  })

  it('Sprint-Block direkt nach dem Warm-up: 4 Sätze, Distanz nach Typ, 150 s; Deload senkt die Sätze', () => {
    const { sessions } = run(layoutOf({ sprintOnDay5: true }), pool)
    const s1 = training(sessions, 1).find((s) => s.day_of_week === 5)!
    expect(s1.blocks.map((b) => b.block_type)).toEqual(['warmup', 'sprint', 'lower_strength', 'accessory', 'cooldown'])
    const sprint = s1.blocks[1].exercises[0]
    expect(sprint.target_sets).toBe(4)
    expect(sprint.target_distance_meters).toBe(20)
    expect(sprint.target_rest_seconds).toBe(150)
    expect(s1.blocks.map((b) => b.order_index)).toEqual([0, 1, 2, 3, 4])
    const s4 = training(sessions, 4).find((s) => s.day_of_week === 5)!
    expect(s4.blocks[1].exercises[0].target_sets).toBe(deloadSets(4))
  })

  it('Sprint-Block in der Spielwoche mit 3 Sätzen', () => {
    const layout = layoutOf({ sprintOnDay5: true })
    layout.placement.days = layout.placement.days.map((d) => (d.day_of_week === 5 ? { ...d, dose: 'maintenance' as const } : d))
    const { sessions } = run(layout, pool)
    const s1 = training(sessions, 1).find((s) => s.day_of_week === 5)!
    expect(s1.blocks.find((b) => b.block_type === 'sprint')!.exercises[0].target_sets).toBe(3)
    expect(s1.mode_slug).toBe('reduced')
  })

  it('Finisher vor dem Cool-down, Titel und Beschreibung wie v2', () => {
    const { sessions } = run(layoutOf({ finisherOnDay3: true }), pool)
    const s = training(sessions, 1).find((x) => x.day_of_week === 3)!
    expect(s.blocks.map((b) => b.block_type)).toEqual(['warmup', 'plyo', 'upper_strength', 'conditioning', 'cooldown'])
    expect(s.description).toContain('Kondition')
    expect(s.name).toBe('Schwerpunkt Oberkörper')
    expect(s.mode_slug).toBe('full')
    expect(training(sessions, 1)[0].name).toBe('Schwerpunkt Beine')
  })

  it('Finisher ohne Familie, die am Tag schon steht; ohne Konflikt unverändert (23.12.)', () => {
    const finisherPool = ['bike_sprint', 'burpee', 'rower_sprint', 'sled_push']
    const day3 = (familyBySlug?: Record<string, string>) =>
      training(run(layoutOf({ finisherOnDay3: true }), pool, { ...ctxFor(pool), finisherPool, ...(familyBySlug ? { familyBySlug } : {}) }).sessions, 1).find((x) => x.day_of_week === 3)!
    const stations = (s: ReturnType<typeof day3>) => s.blocks.find((b) => b.block_type === 'conditioning')!.exercises.map((e) => e.exercise_slug)
    const before = day3()
    const station = stations(before)[0]
    const plyoSlug = before.blocks.find((b) => b.block_type === 'plyo')!.exercises[0].exercise_slug
    // Familie ohne Konflikt am Tag (und dieselbe Übung zweimal zählt nicht): unverändert.
    expect(stations(day3({ [station]: 'solo' }))).toEqual(stations(before))
    // Station teilt die Familie mit der Plyo-Übung des Tages: raus, Ersatz aus dem Pool.
    const after = stations(day3({ [station]: 'plate_taps', [plyoSlug]: 'plate_taps' }))
    expect(after).not.toContain(station)
    expect(after).toHaveLength(stations(before).length)
  })

  it('Zusatz-Block aus dem Auffüllen ohne Übung (Mini-Plyo leer): entfällt ohne Lückenbefund (23.12.)', () => {
    const noUpperPlyo = pool.filter((e) => e.category_slug !== 'upper_body_plyometrics')
    const mini: Slot = { role: 'plyo', blockType: 'plyo', key: 'A:1:plyo:0', weekBlock: 'A', dayOfWeek: 1, index: 0, mini: 'upper', plyoVariant: 'upper', extra: true }
    const fills = new Map([['A:1', { extraSlots: [mini], setBonus: 0, extraCooldown: 0, finisher: false, addedBlocks: [{ block_type: 'plyo', variant: 'upper' }] }]])
    const { sessions } = run(layoutOf(), noUpperPlyo, ctxFor(noUpperPlyo), [mini], fills)
    const d1 = training(sessions, 1).find((x) => x.day_of_week === 1)!
    expect(d1.blocks.some((b) => b.block_type === 'plyo')).toBe(false)
    expect(d1.dropped_blocks ?? []).not.toContainEqual(expect.objectContaining({ block_type: 'plyo', reason: 'coverage' }))
  })

  it('MD-1: Beschreibung Spielvorbereitung statt der Bausteine', () => {
    const layout = layoutOf()
    layout.placement.days = layout.placement.days.map((d) => (d.day_of_week === 1 ? { ...d, days_to_game: 1 } : d))
    const { sessions } = run(layout, pool)
    const md1 = training(sessions, 1).find((x) => x.day_of_week === 1)!
    expect(md1.description).toBe(MATCH_PREP_DESCRIPTION)
    expect(training(sessions, 1).find((x) => x.day_of_week !== 1)!.description).not.toBe(MATCH_PREP_DESCRIPTION)
  })

  it('Warm-up-Halten höchstens 30 s, Rahmen ohne Satzpausen', () => {
    // Warm-up nur aus Halte-Übungen, Regel mit 40 s → capWarmupHolds kappt auf 30.
    const holdPool = pool.map((e) => (e.roles.includes('warmup_mobility') ? { ...e, measurement_type: 'duration', mobility_type: 'dynamic' } : e))
    const ctx = ctxFor(holdPool)
    ctx.dosing = { ...ctx.dosing, rules: ctx.dosing.rules.map((r) => (r.block_type === 'warmup' && r.unit === 'seconds' ? { ...r, seconds: 40 } : r)) }
    const { sessions } = run(layoutOf(), holdPool, ctx)
    const holds = training(sessions, 1).flatMap((s) => s.blocks.find((b) => b.block_type === 'warmup')!.exercises)
      .filter((e) => e.exercise_slug.startsWith('mob_'))
    expect(holds.length).toBeGreaterThan(0)
    for (const e of holds) expect(e.target_duration_seconds).toBe(30)
    for (const s of training(sessions, 1)) {
      const warmup = s.blocks.find((b) => b.block_type === 'warmup')!
      expect(warmup.exercises.length).toBeGreaterThan(0)
      for (const e of warmup.exercises) expect(e.target_duration_seconds).toBeLessThanOrEqual(30)
      for (const b of s.blocks.filter((x) => x.block_type === 'warmup' || x.block_type === 'cooldown')) {
        for (const e of b.exercises) expect(e.target_rest_seconds).toBe(0)
      }
    }
  })

  it('Einsteiger: Hauptübungen auch im schweren Slot 3 × 8–10, 90 s, keine Zusatzsätze; leichte Ergänzung bleibt', () => {
    const beginnerRules = (['lower_strength', 'upper_strength'] as const).flatMap((block_type) => ([1, 2, 3] as const).map((stufe) => ({
      block_type, goal: null, slot: 'beginner', stufe, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90,
    })))
    const base = ctxFor(pool)
    const ctx = { ...base, beginner: true, dosing: { ...base.dosing, rules: [...base.dosing.rules, ...beginnerRules] } }
    const fills = new Map([['A:1', { extraSlots: [], setBonus: 1, extraCooldown: 0, finisher: false, addedBlocks: [] }]])
    const { sessions } = run(layoutOf(), pool, ctx, [], fills)
    const main = rows(training(sessions, 1)[0]).filter((e) => e.block_type.endsWith('_strength') && e.pattern_emphasis)
    expect(main.length).toBeGreaterThan(0)
    for (const e of main) {
      expect([e.target_sets, e.target_reps_min, e.target_reps_max, e.target_rest_seconds]).toEqual([3, 8, 10, 90])
      expect(e.resolved_dosing.role).toBe('beginner')
    }
  })

  it('Einsteiger mit Zusatzsätzen: Hauptübungen bleiben bei 3, Accessory bekommt die Sätze (Deckel 4)', () => {
    const beginnerRules = (['lower_strength', 'upper_strength'] as const).flatMap((block_type) => ([1, 2, 3] as const).map((stufe) => ({
      block_type, goal: null, slot: 'beginner', stufe, unit: 'reps' as const, sets: 3, reps_min: 8, reps_max: 10, seconds: null, rest_seconds: 90,
    })))
    const base = ctxFor(pool)
    const ctx = { ...base, beginner: true, dosing: { ...base.dosing, rules: [...base.dosing.rules, ...beginnerRules] } }
    const acc: Slot = { role: 'accessory', blockType: 'accessory', index: 0, key: 'A:1:accessory:0', weekBlock: 'A', dayOfWeek: 1, extra: true }
    const fillWith = (setBonus: number) => new Map([['A:1', { extraSlots: [acc], setBonus, extraCooldown: 0, finisher: false, addedBlocks: [{ block_type: 'accessory', variant: null }] }]])
    const accRow = (bonus: number) => rows(training(run(layoutOf(), pool, ctx, [acc], fillWith(bonus)).sessions, 1)[0]).find((e) => e.block_type === 'accessory')!
    const plain = accRow(0)
    const { sessions } = run(layoutOf(), pool, ctx, [acc], fillWith(2))
    const w1 = rows(training(sessions, 1)[0])
    for (const e of w1.filter((r) => r.block_type.endsWith('_strength') && r.pattern_emphasis)) {
      expect(e.target_sets).toBe(3)
      expect(e.resolved_dosing.extra_sets).toBeUndefined()
    }
    const withSets = w1.find((e) => e.block_type === 'accessory')!
    expect(withSets.target_sets).toBe(Math.min(4, plain.target_sets + 2))
    // Der Schnappschuss trägt den tatsächlich gelegten Zuschlag (nach dem Deckel).
    expect(withSets.resolved_dosing.extra_sets).toBe(withSets.target_sets - plain.target_sets)
  })

  it('Puls-Phase: abwechselnde Übung (High Knees) mit 75 s pro Seite', () => {
    const pulsPool = [...pool, ex({ slug: 'high_knees', roles: ['puls'], category_slug: 'sprints', measurement_type: 'duration', laterality: 'alternating' })]
    const { sessions } = run(layoutOf(), pulsPool, { ...ctxFor(pulsPool), perSideSlugs: new Set(['high_knees']) })
    const first = training(sessions, 1)[0].blocks.find((b) => b.block_type === 'warmup')!.exercises[0]
    expect([first.exercise_slug, first.target_duration_seconds]).toEqual(['high_knees', WARMUP_PULSE_SECONDS / 2])
  })

  it('Puls-Phase vorn im Warm-up: 1 × 150 s ohne Schnappschuss, auch in Woche 4', () => {
    const pulsPool = [...pool, ...many(4, (i) => ex({ slug: `puls_${i}`, roles: ['puls'], category_slug: 'conditioning', measurement_type: 'duration' }))]
    const { sessions } = run(layoutOf(), pulsPool, ctxFor(pulsPool))
    for (const week of [1, 3, 4]) {
      for (const s of training(sessions, week)) {
        const first = s.blocks.find((b) => b.block_type === 'warmup')!.exercises[0] as Ex
        expect(first.exercise_slug).toMatch(/^puls_/)
        expect([first.target_sets, first.target_duration_seconds, first.target_rest_seconds]).toEqual([1, WARMUP_PULSE_SECONDS, 0])
        expect(first.resolved_dosing).toBeUndefined()
      }
    }
  })

  it('leerer Block → dropped_blocks mit reason coverage, Warm-up/Cool-down bleiben', () => {
    // Kein Core im Pool → Core-Block an Tag 1 leer.
    const { sessions, notes } = run(layoutOf({ coreOnDay1: true }), pool)
    for (const w of [1, 2, 3, 4]) {
      const s = training(sessions, w)[0]
      expect(s.blocks.some((b) => b.block_type === 'core')).toBe(false)
      expect(s.dropped_blocks).toEqual([{ block_type: 'core', reason: 'coverage' }])
      expect(s.blocks[0].block_type).toBe('warmup')
      expect(s.blocks[s.blocks.length - 1].block_type).toBe('cooldown')
    }
    expect(notes.some((n) => n.includes('core'))).toBe(true)
    // Ohne leeren Block kein dropped_blocks
    const plain = run(layoutOf(), pool)
    expect(training(plain.sessions, 1)[0].dropped_blocks).toBeUndefined()
  })

  describe('Woche 4 an Spielwochen-Tagen (Review T14)', () => {
    const corePool = [
      ...pool,
      ...many(3, (i) => ex({ slug: `crunch_${i}`, roles: ['core'], category_slug: 'strength' })),
      ...many(2, (i) => ex({ slug: `plank_${i}`, roles: ['core'], category_slug: 'strength', measurement_type: 'duration', isometric_type: 'yielding' })),
    ]
    const maintenanceLayout = () => {
      const layout = layoutOf({ coreOnDay1: true })
      layout.placement.days = layout.placement.days.map((d) => ({ ...d, dose: 'maintenance' as const }))
      return layout
    }

    it('W4 = W3 bis auf Sätze (deloadSets) und kg (deloadLoad); Stufe wie W3', () => {
      const ctx = ctxFor(corePool)
      const { sessions } = run(maintenanceLayout(), corePool, ctx)
      const w3 = training(sessions, 3).flatMap(rows)
      const w4 = training(sessions, 4).flatMap(rows)
      expect(w4.map((e) => e.exercise_slug)).toEqual(w3.map((e) => e.exercise_slug))
      let kg = 0
      w3.forEach((e3, j) => {
        const e4 = w4[j]
        expect(e4.target_reps_min).toBe(e3.target_reps_min)
        expect(e4.target_reps_max).toBe(e3.target_reps_max)
        expect(e4.target_duration_seconds).toBe(e3.target_duration_seconds)
        expect(e4.target_distance_meters).toBe(e3.target_distance_meters)
        expect(e4.target_rest_seconds).toBe(e3.target_rest_seconds)
        expect(e4.target_sets).toBe(deloadSets(e3.target_sets))
        if (e3.resolved_dosing) {
          expect(e3.resolved_dosing.mode).toBe('reduced')
          expect(e4.resolved_dosing.mode).toBe('deload')
          expect(e4.resolved_dosing.reduced_base).toBe(true)
          expect(e4.resolved_dosing.stufe).toBe(e3.resolved_dosing.stufe)
        }
        if (e3.resolved_load?.type === 'kg') {
          kg++
          expect(e4.resolved_load).toEqual(deloadLoad(e3.resolved_load as LoadSnapshot))
          expect(e4.target_load_value).toBe(deloadLoad(e3.resolved_load as LoadSnapshot).value)
        }
      })
      expect(kg).toBeGreaterThan(3)
      expect(w3.some((e) => e.block_type === 'plyo')).toBe(true)
      expect(w3.some((e) => e.exercise_slug.startsWith('plank_') || e.exercise_slug.startsWith('crunch_'))).toBe(true)
    })

    it('Dosierungs-Route beim Öffnen: W4-Snapshot stabil (kein Update), Wdh. wie W3', () => {
      const ctx = ctxFor(corePool)
      const { sessions } = run(maintenanceLayout(), corePool, ctx)
      const toRows = (w: number): SessionDosingRow[] => training(sessions, w).flatMap(rows)
        .filter((e) => e.resolved_dosing)
        .map((e, i) => ({
          id: `${w}-${i}`, exercise_id: e.exercise_slug, block_type: e.block_type, exercise: ctx.dosing.exercises[e.exercise_slug],
          target_sets: e.target_sets, target_reps_min: e.target_reps_min, target_reps_max: e.target_reps_max,
          target_duration_seconds: e.target_duration_seconds, target_distance_meters: e.target_distance_meters,
          target_rest_seconds: e.target_rest_seconds, resolved_dosing: e.resolved_dosing,
        }))
      const args = { goal: ctx.dosing.goal, rules: ctx.dosing.rules, completedByExerciseId: ctx.dosing.completedBySlug }
      const w4 = toRows(4)
      expect(w4.length).toBeGreaterThan(5)
      expect(planSessionDosingUpdates(w4, args)).toEqual([])
      expect(planSessionDosingUpdates(toRows(3), args)).toEqual([])
      // Ohne reduced_base nähme die Route die volle Stufe → Updates (Gegenprobe).
      const stripped = w4.map((r) => ({ ...r, resolved_dosing: { ...r.resolved_dosing!, reduced_base: undefined } }))
      expect(planSessionDosingUpdates(stripped, args).length).toBeGreaterThan(0)
    })

    it('AMRAP in W4 aus, in W3 an', () => {
      const crunchPool = corePool.filter((e) => !e.slug.startsWith('plank_'))
      const { sessions } = run(maintenanceLayout(), crunchPool)
      const amrap = (w: number) => training(sessions, w).flatMap(rows).filter((e) => e.is_amrap).length
      expect(amrap(3)).toBeGreaterThan(0)
      expect(amrap(4)).toBe(0)
    })
  })

  describe('Last im Power-Block (Spec §5.6, Task 22)', () => {
    // jump_0..3 = Power-Übungen mit kg-Equipment, jump_4/5 = Medball (bodyweight).
    const powerSlugs = new Set(['jump_0', 'jump_1', 'jump_2', 'jump_3'])
    const powerCtx = (): AssembleContext => {
      const ctx = ctxFor(pool)
      return {
        ...ctx,
        loads: {
          ...ctx.loads,
          exercises: {
            ...ctx.loads.exercises,
            ...Object.fromEntries([...powerSlugs].map((s) => [s, { lastSet: { weight: 100, reps: 5, blockType: 'lower_strength' } }])),
          },
        },
        bodyweightOnlySlugs: new Set([...ctx.bodyweightOnlySlugs].filter((s) => !powerSlugs.has(s))),
        powerLoadSlugs: powerSlugs,
      }
    }
    const plyoRows = (sessions: Array<PlannedSessionLike & { week_index: number }>, w: number) =>
      training(sessions, w).flatMap(rows).filter((e) => e.block_type === 'plyo')

    it('Power-Zeilen: Kraft-Log 100 × 5 → 67,5 kg in Woche 1–3, Woche 4 10 % darunter; Medball ohne kg', () => {
      const { sessions } = run(layoutOf(), pool, powerCtx())
      let power = 0
      for (const w of [1, 2, 3, 4]) {
        for (const e of plyoRows(sessions, w)) {
          if (powerSlugs.has(e.exercise_slug)) {
            power++
            const value = w === 4 ? 60 : 67.5
            expect(e).toMatchObject({ target_load_type: 'kg', target_load_value: value, resolved_load: { type: 'kg', value, source: 'log', power: true } })
            expect(e.is_amrap).toBeFalsy()
          } else {
            expect(e.target_load_type).toBe('bodyweight')
            expect(e.resolved_load).toBeUndefined()
          }
        }
      }
      expect(power).toBeGreaterThan(0)
    })

    it('ohne powerLoadSlugs bleibt der Power-Block ohne Last (wie vor Task 22)', () => {
      const { powerLoadSlugs: _, ...ctx } = powerCtx()
      const { sessions } = run(layoutOf(), pool, ctx)
      const plyo = [1, 3, 4].flatMap((w) => plyoRows(sessions, w))
      expect(plyo.length).toBeGreaterThan(0)
      for (const e of plyo) expect(e.resolved_load).toBeUndefined()
    })

    it('Dosierungs-Route beim Öffnen: Power-Zeilen aller Wochen stabil (kein Sprung)', () => {
      const ctx = powerCtx()
      const { sessions } = run(layoutOf(), pool, ctx)
      for (const w of [1, 3, 4]) {
        const loadRows: SessionLoadRow[] = plyoRows(sessions, w).filter((e) => e.resolved_load).map((e, i) => ({
          id: `${w}-${i}`, exercise_id: e.exercise_slug, block_type: 'plyo', measurement_type: 'reps',
          target_reps_min: e.target_reps_min, target_reps_max: e.target_reps_max, target_distance_meters: null,
          target_load_type: e.target_load_type, target_load_value: e.target_load_value, resolved_load: e.resolved_load,
          deload: e.resolved_dosing?.mode === 'deload',
        }))
        expect(loadRows.length).toBeGreaterThan(0)
        expect(planSessionLoadUpdates(loadRows, { bodyweightKg: 80, exercisesById: ctx.loads.exercises })).toEqual([])
      }
    })
  })

  it('Distanz-Zeilen außerhalb des Rahmens: W4-Sätze per deloadSets', () => {
    const distPool = pool.map((e) => (e.roles.includes('accessory') ? { ...e, measurement_type: 'distance' } : e))
    const { sessions } = run(layoutOf(), distPool)
    const acc = (w: number) => training(sessions, w).flatMap(rows).filter((e) => e.block_type === 'accessory')
    expect(acc(3).length).toBeGreaterThan(0)
    for (const e of acc(3)) expect(e.target_sets).toBe(2)
    for (const e of acc(4)) expect(e.target_sets).toBe(deloadSets(2))
  })

  it('Notes je Wochen-Block nur einmal', () => {
    const { notes } = run(layoutOf({ coreOnDay1: true }), pool)
    const core = notes.filter((n) => n.includes('core'))
    expect(core).toHaveLength(2)
    expect(new Set(notes).size).toBe(notes.length)
  })

  it('mutiert die Eingaben nicht', () => {
    const r = run(layoutOf({ sprintOnDay5: true, finisherOnDay3: true }), pool)
    expect(r.unchanged()).toBe(true)
  })
})

describe('bodyweightMainSlugs (20.12.)', () => {
  const sel = (blockType: string, over: Partial<V3Exercise>): Selection =>
    ({ slot: { blockType } as Slot, exercise: ex(over), reason: '', candidateCount: 1 })
  const reps = { split_squat: 'reps', pull_up: 'reps', dips: 'reps', chair_dip: 'reps', nordic: 'reps', goblet: 'reps', wall_sit: 'duration', box_jump: 'reps' }

  it('Kraftübungen ohne Zusatzlast mit Wdh. — ohne heavy_ok, ohne schwere vertikale (Intensität ≥ 5), ohne Lastklasse ≥ 2', () => {
    const out = bodyweightMainSlugs([
      sel('lower_strength', { slug: 'split_squat', load_class: 1, strength_pattern: 'knee_dominant' }),
      sel('upper_strength', { slug: 'pull_up', load_class: 1, strength_pattern: 'pull_vertical', intensity_score: 6 }),
      sel('upper_strength', { slug: 'dips', load_class: 1, strength_pattern: 'push_vertical', intensity_score: 6 }),
      sel('upper_strength', { slug: 'chair_dip', load_class: 1, strength_pattern: 'push_vertical', intensity_score: 4 }),
      sel('lower_strength', { slug: 'nordic', load_class: 1, strength_pattern: 'hinge', heavy_ok: true }),
      sel('lower_strength', { slug: 'goblet', load_class: 2, strength_pattern: 'knee_dominant' }),
      sel('lower_strength', { slug: 'wall_sit', load_class: 1, strength_pattern: 'knee_dominant' }),
      sel('plyo', { slug: 'box_jump', load_class: 1 }),
    ], reps)
    expect([...out]).toEqual(['split_squat', 'chair_dip'])
  })
})
