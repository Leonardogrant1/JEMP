import { describe, it, expect } from 'vitest'
import type { PlacedDay } from '../../week-layout'
import type { PlannedSessionLike } from '../../v2/build-speed-session'
import type { DosingContext } from '../../v2/apply-dosing'
import { DOSING_RULE_SEED } from '../../v2/dosing-rules-seed'
import { fillConditioningSession, fillMobilitySession, fillSpeedSession } from '../prebuilt-fill'
import type { V3Exercise } from '../types'
import { ex } from './helpers'

const meta = { perSideSlugs: new Set<string>(), footworkSlugs: new Set<string>() }
const day = (minutes: number, over: Partial<PlacedDay> = {}): PlacedDay => ({
  day_of_week: 2, session_type: 'speed', minutes, dose: 'normal', carries_sprint_block: false,
  carries_conditioning_finisher: false, heavy_lower: false, suppress_micro_dose: false, ...over,
})
const row = (slug: string, over: Record<string, unknown> = {}) => ({
  exercise_slug: slug, order_index: 0, notes: '', target_sets: 1, target_reps_min: -1, target_reps_max: -1,
  target_duration_seconds: -1, target_distance_meters: -1, target_rest_seconds: 0,
  target_load_type: 'bodyweight' as const, target_load_value: -1, ...over,
})
const session = (blocks: PlannedSessionLike['blocks'], name = 'Sprint-Einheit'): PlannedSessionLike => ({
  name, mode_slug: 'full', estimated_duration_minutes: 0, day_of_week: 2, order_index: 0,
  session_type: 'speed', description: '', pause_between_sets: 120, blocks,
})

/** Kurze Sprint-Session: 3 Sprints, kein COD — ~13 min. */
const shortSpeed = () => session([
  { block_type: 'warmup', order_index: 0, focused_category_slug: 'mobility', exercises: [row('easy_jog', { target_duration_seconds: 240 })] },
  { block_type: 'sprint', order_index: 1, focused_category_slug: 'sprints', exercises: [row('sprint_0', { target_sets: 3, target_distance_meters: 20, target_rest_seconds: 150 })] },
  { block_type: 'cooldown', order_index: 2, focused_category_slug: 'mobility', exercises: [row('easy_jog', { target_duration_seconds: 180 })] },
])

const pool: V3Exercise[] = [
  ex({ slug: 'nordic', roles: ['accessory'], focus: 'hamstring' }),
  ex({ slug: 'calf_raise', roles: ['accessory'], focus: 'wade' }),
  ex({ slug: 'tibialis_raise', roles: ['accessory'], focus: 'wade' }),
  ex({ slug: 'copenhagen', roles: ['accessory'], focus: 'leiste' }),
  ex({ slug: 'plank', roles: ['core'] }),
  ex({ slug: 'dead_bug', roles: ['core'] }),
  ex({ slug: 'pigeon', roles: ['cooldown'], category_slug: 'mobility', measurement_type: 'duration', mobility_type: 'static' }),
  ex({ slug: 'leg_swing', roles: ['cooldown'], category_slug: 'mobility', mobility_type: 'dynamic' }),
  ex({ slug: 'sprint_1', roles: ['sprint'], category_slug: 'sprints', sprint_type: 'acceleration' }),
]
const dosing: DosingContext = {
  goal: 'strength', rules: DOSING_RULE_SEED, completedBySlug: {},
  exercises: Object.fromEntries(pool.map((e) => [e.slug, {
    slug: e.slug, measurement_type: e.measurement_type, laterality: e.laterality, plyo_slot: null, isometric_type: null, dosing_override: null,
  }])),
}
const fill = (s: PlannedSessionLike, minutes: number, avoid: string[] = []) => fillSpeedSession(s, {
  dosing, meta, avoidSlugs: new Set(avoid), day: day(minutes), pool, order: (p) => [...p].sort((a, b) => a.slug.localeCompare(b.slug)),
})
const slugs = (s: PlannedSessionLike, bt: string) => s.blocks.find((b) => b.block_type === bt)?.exercises.map((e) => e.exercise_slug) ?? []

describe('fillSpeedSession', () => {
  it('Prophylaxe (Hamstring → Wade → Adduktoren → Tibialis) → Core → Mobility, nie zusätzliche Sprints', () => {
    const r = fill(shortSpeed(), 60)
    expect(slugs(r, 'accessory')).toEqual(['nordic', 'calf_raise', 'copenhagen', 'tibialis_raise'])
    expect(slugs(r, 'sprint')).toEqual(['sprint_0'])
    expect(r.blocks.map((b) => b.block_type)).toEqual(['warmup', 'sprint', 'accessory', 'core', 'cooldown'])
    // Dosiert nach Regel, mit Schnappschuss.
    for (const e of r.blocks.find((b) => b.block_type === 'accessory')!.exercises) expect((e as any).resolved_dosing).toBeDefined()
    expect(r.estimated_duration_minutes).toBeLessThanOrEqual(63)
  })
  it('hört bei 80 % auf', () => {
    const base = fill(shortSpeed(), 1000)
    const r = fill(shortSpeed(), 20)
    expect(r.estimated_duration_minutes).toBeGreaterThanOrEqual(16)
    expect(r.blocks.flatMap((b) => b.exercises).length).toBeLessThan(base.blocks.flatMap((b) => b.exercises).length)
  })
  it('schon über 80 %: unverändert bis auf die Dauer', () => {
    const r = fill(shortSpeed(), 14)
    expect(r.blocks.map((b) => b.block_type)).toEqual(['warmup', 'sprint', 'cooldown'])
    expect(r.estimated_duration_minutes).toBeGreaterThan(0)
  })
  it('Mobility nur statisch, Übungen der Kraft-Tage nur ohne Alternative', () => {
    const r = fill(shortSpeed(), 1000, ['nordic'])
    expect(slugs(r, 'cooldown')).not.toContain('leg_swing')
    expect(slugs(r, 'accessory')[0]).toBe('nordic')
  })
})

describe('fillConditioningSession', () => {
  const cond = (rows: ReturnType<typeof row>[], name = 'Conditioning — Intervalle') => ({ ...session([
    { block_type: 'conditioning', order_index: 0, focused_category_slug: 'lower_body_plyometrics', exercises: rows },
  ], name), session_type: 'conditioning' as const })
  it('Stationen reihum eine Runde mehr, höchstens doppelt so viele, nie über 105 %', () => {
    const base = cond([0, 1, 2].map((i) => row(`s${i}`, { target_duration_seconds: 30, target_rest_seconds: 30, target_rounds: 4 })))
    const r = fillConditioningSession(base, 22, meta)
    const rounds = r.blocks[0].exercises.map((e) => e.target_rounds)
    expect(rounds.every((n) => n! >= 4 && n! <= 8)).toBe(true)
    expect(r.estimated_duration_minutes).toBeGreaterThanOrEqual(20)
    expect(r.estimated_duration_minutes).toBeLessThanOrEqual(23)
    // Deckel: doppelt so viele Runden wie geplant, auch wenn das Ziel weiter weg ist.
    expect(fillConditioningSession(base, 60, meta).blocks[0].exercises.every((e) => e.target_rounds === 8)).toBe(true)
  })
  it('Rundenformat höchstens 5 Runden, Dauerlauf bleibt', () => {
    const rounds = cond([row('bag', { target_duration_seconds: 180, target_rest_seconds: 60, target_rounds: 3 })], 'Conditioning — Rounds')
    expect(fillConditioningSession(rounds, 90, meta).blocks[0].exercises[0].target_rounds).toBe(5)
    const run = cond([row('jog', { target_duration_seconds: 1800, target_rounds: 1 })], 'Conditioning — Basis')
    expect(fillConditioningSession(run, 90, meta).blocks[0].exercises[0].target_duration_seconds).toBe(1800)
  })
})

describe('fillMobilitySession', () => {
  it('erweitert den Hauptteil, bis 90 % erreicht sind', () => {
    const build = (extra: number) => ({ ...session([{ block_type: 'mobility', order_index: 0, focused_category_slug: 'mobility',
      exercises: Array.from({ length: 5 + extra }, (_, i) => row(`m${i}`, { target_sets: 2, target_duration_seconds: 45, target_rest_seconds: 30 })) }]), session_type: 'mobility' as const })
    const r = fillMobilitySession(build, 20, meta)!
    expect(r.estimated_duration_minutes).toBeGreaterThanOrEqual(18)
    expect(r.estimated_duration_minutes).toBeLessThanOrEqual(21)
    expect(fillMobilitySession(() => null, 20, meta)).toBeNull()
  })
})
