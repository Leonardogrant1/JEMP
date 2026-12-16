import { describe, it, expect } from 'vitest'
import { scoreCandidate, pickBest, seedRank, SCORE, type ScoreContext } from '../score'
import { exerciseFamily } from '../../v2/week-variation'
import { ex as baseEx } from './helpers'
import type { V3Exercise } from '../types'

// scoreCandidate liest die Rollen nicht; 'kraft' nur zur Lesbarkeit.
const ex = (over: Partial<V3Exercise>): V3Exercise => baseEx({ roles: ['kraft'], ...over })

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
      preferred: 10, planeTarget: 15, directionTarget: 15, levelNear: 5, heavyIntensityFactor: 3, levelTooLow: -20,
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

  describe('Power-Block (Spec 5.6)', () => {
    const plyo = (slug: string, over: Partial<V3Exercise> = {}) => baseEx({
      slug, category_slug: 'lower_body_plyometrics', roles: ['plyo'], plyo_slot: 'explosive',
      plyo_direction: 'vertical', power_type: 'plyometric', ...over,
    })

    it('Richtung gibt nur Bonus: passende Richtung schlägt eine sonst gleiche ohne', () => {
      const boxJump = plyo('box_jump', { plyo_direction: 'vertical' })
      const broadJump = plyo('broad_jump', { plyo_direction: 'horizontal' })
      const c = ctx({ powerType: 'plyometric', directionTarget: 'horizontal' })
      expect(scoreCandidate(broadJump, c).score - scoreCandidate(boxJump, c).score).toBe(SCORE.directionTarget)
      expect(scoreCandidate(broadJump, c).parts).toContain('Richtung horizontal')
      expect(scoreCandidate(boxJump, c).parts).not.toContain('Richtung horizontal')
      for (const planCount of [1, 2, 3, 4, 5]) {
        expect(pickBest([boxJump, broadJump], c, { userId: 'u', planCount, slotKey: 'A:1:plyo:0' })!.exercise.slug).toBe('broad_jump')
      }
    })

    it('im plyometric-Slot gewinnt keine Klasse-2-Übung nur wegen der Lastklasse', () => {
      const weighted = plyo('dumbbell_jump_squat', { load_class: 2 })
      const bodyweight = plyo('jump_squat', { load_class: 1 })
      const c = ctx({ topLoadClass: 2, powerType: 'plyometric' })
      expect(scoreCandidate(weighted, c).score).toBe(scoreCandidate(bodyweight, c).score)
      expect(scoreCandidate(weighted, c).parts).toContain('Klasse 2')
      // Gewinner nur über den Seed: über mehrere Pläne gewinnt auch die Klasse-1-Übung.
      const winners = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((planCount) =>
        pickBest([weighted, bodyweight], c, { userId: 'u', planCount, slotKey: 'A:1:plyo:0' })!.exercise.slug))
      expect(winners).toEqual(new Set(['dumbbell_jump_squat', 'jump_squat']))
      // Im ballistic-Slot wirkt die Lastklasse wie überall.
      const b = ctx({ topLoadClass: 2, powerType: 'ballistic' })
      expect(scoreCandidate(weighted, b).score - scoreCandidate(bodyweight, b).score).toBe(45)
    })

    it('Begründung nennt den Power-Typ', () => {
      const powerClean = plyo('power_clean', {
        category_slug: 'strength', roles: ['kraft', 'plyo'], strength_pattern: 'hinge', power_type: 'ballistic', load_class: 3,
      })
      const best = pickBest([powerClean], ctx({ topLoadClass: 3, powerType: 'ballistic', directionTarget: 'vertical' }),
        { userId: 'u', planCount: 1, slotKey: 'A:1:plyo:0' })!
      expect(best.reason).toBe('ballistic · Klasse 3 · Richtung vertical')
    })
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
