import { describe, it, expect } from 'vitest'
import { scoreCandidate, pickBest, seedRank, SCORE, type ScoreContext } from '../score'
import { exerciseFamily } from '../../v2/week-variation'
import type { V3Exercise } from '../types'

function ex(over: Partial<V3Exercise>): V3Exercise {
  return {
    id: over.slug ?? 'x', slug: 'x', name: 'X', category_slug: 'strength',
    body_region: null, dominant_region: null, strength_pattern: null, plyo_type: null,
    plyo_slot: null, plyo_direction: null, isometric_type: null, dosing_override: null,
    core_type: null, sprint_type: null, covered_patterns: null, laterality: 'bilateral',
    min_level: 1, max_level: 100, intensity_score: 5, measurement_type: 'reps',
    legacy_block_slugs: null, movement_type: 'sagittal', is_explosive: false, regions: null,
    roles: ['kraft'], heavy_ok: false, focus: null, role_max_level: null, load_class: 1, user_level: null,
    ...over,
  }
}

const ctx = (over: Partial<ScoreContext> = {}): ScoreContext => ({
  topLoadClass: 2, heavy: false, usedInA: new Set(), lastPlanSlug: null, quickRegen: false, planeTarget: null,
  ...over,
})

const dbRow = ex({ slug: 'dumbbell_row', strength_pattern: 'pull_horizontal', load_class: 2 })
const bandRow = ex({ slug: 'band_row', strength_pattern: 'pull_horizontal', load_class: 1 })

describe('SCORE', () => {
  it('Konstanten wie in Spec 5.2', () => {
    expect(SCORE).toEqual({
      loadClassHigh: 30, loadClass1WithAlternative: -15, loadClass1Only: 30,
      usedInA: -25, lastPlan: -10, lastPlanQuick: -40,
      preferred: 10, planeTarget: 15, levelNear: 5, heavyIntensityFactor: 3,
    })
  })
})

describe('scoreCandidate', () => {
  it('Kurzhantel-Row (Klasse 2) schlägt Band-Row (Klasse 1) bei topLoadClass 2: +30 zu −15', () => {
    expect(scoreCandidate(dbRow, ctx()).score).toBe(30)
    expect(scoreCandidate(bandRow, ctx()).score).toBe(-15)
  })

  it('Klasse 2 und 3 gleich', () => {
    const legPress = ex({ slug: 'leg_press', strength_pattern: 'knee_dominant', load_class: 3 })
    const bss = ex({ slug: 'dumbbell_bulgarian_split_squat', strength_pattern: 'knee_dominant', load_class: 2 })
    const c = ctx({ topLoadClass: 3 })
    expect(scoreCandidate(legPress, c).score).toBe(30)
    expect(scoreCandidate(bss, c).score).toBe(30)
    // Gewinner hängt nur am Seed
    const seed = { userId: 'u1', planCount: 1, slotKey: 'A:1:lower_strength:0' }
    const expected = seedRank('u1', 1, seed.slotKey, 'leg_press') < seedRank('u1', 1, seed.slotKey, 'dumbbell_bulgarian_split_squat')
      ? 'leg_press' : 'dumbbell_bulgarian_split_squat'
    expect(pickBest([legPress, bss], c, seed)!.exercise.slug).toBe(expected)
    expect(pickBest([bss, legPress], c, seed)!.exercise.slug).toBe(expected)
  })

  it('nur Klasse 1 verfügbar → Band-Row +30', () => {
    expect(scoreCandidate(bandRow, ctx({ topLoadClass: 1 })).score).toBe(30)
  })

  it('letzter Plan an gleicher Stelle: −10, schneller Neustart −40', () => {
    expect(scoreCandidate(dbRow, ctx({ lastPlanSlug: 'dumbbell_row' })).score).toBe(30 - 10)
    expect(scoreCandidate(dbRow, ctx({ lastPlanSlug: 'dumbbell_row', quickRegen: true })).score).toBe(30 - 40)
    expect(scoreCandidate(dbRow, ctx({ lastPlanSlug: 'band_row', quickRegen: true })).score).toBe(30)
  })

  it('im A-Block benutzt (auch als Variante) −25', () => {
    const used = new Set([exerciseFamily('kettlebell_row')])
    expect(scoreCandidate(dbRow, ctx({ usedInA: used })).score).toBe(30 - 25)
  })

  it('Sport-Präferenz +10, Ebenen-Ziel +15, Level-Nähe +5', () => {
    expect(scoreCandidate({ ...dbRow, preferred: true }, ctx()).score).toBe(40)
    expect(scoreCandidate({ ...dbRow, movement_type: 'frontal' }, ctx({ planeTarget: 'frontal' })).score).toBe(45)
    expect(scoreCandidate({ ...dbRow, movement_type: 'sagittal' }, ctx({ planeTarget: 'frontal' })).score).toBe(30)
    // Level 60: oberes Drittel darunter = 40..60
    expect(scoreCandidate({ ...dbRow, min_level: 45, user_level: 60 }, ctx()).score).toBe(35)
    expect(scoreCandidate({ ...dbRow, min_level: 40, user_level: 60 }, ctx()).score).toBe(35)
    expect(scoreCandidate({ ...dbRow, min_level: 30, user_level: 60 }, ctx()).score).toBe(30)
    expect(scoreCandidate({ ...dbRow, min_level: 45, user_level: null }, ctx()).score).toBe(30)
  })

  it('schwerer Slot: + intensity_score × 3', () => {
    expect(scoreCandidate({ ...dbRow, intensity_score: 8 }, ctx({ heavy: true })).score).toBe(30 + 24)
    expect(scoreCandidate({ ...dbRow, intensity_score: 8 }, ctx()).score).toBe(30)
  })

  it('Begründung enthält Muster und Klasse', () => {
    const { parts } = scoreCandidate(dbRow, ctx({ usedInA: new Set(['other']) }))
    expect(parts).toContain('pull_horizontal')
    expect(parts).toContain('Klasse 2')
    const best = pickBest([dbRow], ctx({ usedInA: new Set(['other']) }), { userId: 'u', planCount: 1, slotKey: 'B:1:upper_strength:0' })!
    expect(best.reason).toBe('pull_horizontal · Klasse 2 · neu im Block B')
  })
})

describe('seedRank / pickBest', () => {
  it('FNV-1a 32 Bit, deterministisch', () => {
    const a = seedRank('u1', 3, 'A:1:plyo:0', 'box_jump')
    expect(a).toBe(seedRank('u1', 3, 'A:1:plyo:0', 'box_jump'))
    expect(Number.isInteger(a) && a >= 0 && a < 2 ** 32).toBe(true)
    expect(a).not.toBe(seedRank('u1', 4, 'A:1:plyo:0', 'box_jump'))
  })

  it('leere Kandidaten → null', () => {
    expect(pickBest([], ctx(), { userId: 'u', planCount: 1, slotKey: 'k' })).toBeNull()
  })

  it('höchster Punktwert gewinnt unabhängig vom Seed', () => {
    for (let p = 0; p < 10; p++) {
      expect(pickBest([bandRow, dbRow], ctx(), { userId: 'u', planCount: p, slotKey: 'k' })!.exercise.slug).toBe('dumbbell_row')
    }
  })

  it('Gleichstand: gleicher Seed → gleicher Gewinner; anderer planCount → anderer Gewinner möglich', () => {
    const tied = ['goblet_squat', 'dumbbell_split_squat', 'kettlebell_front_squat']
      .map((slug) => ex({ slug, strength_pattern: 'knee_dominant', load_class: 2 }))
    const seed = { userId: 'user-42', planCount: 7, slotKey: 'A:2:lower_strength:1' }
    const first = pickBest(tied, ctx(), seed)!.exercise.slug
    expect(pickBest([...tied].reverse(), ctx(), seed)!.exercise.slug).toBe(first)

    const winners = new Set<string>()
    for (let p = 0; p < 10; p++) winners.add(pickBest(tied, ctx(), { ...seed, planCount: p })!.exercise.slug)
    expect(winners.size).toBeGreaterThan(1)
  })
})
