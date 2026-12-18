import { describe, it, expect } from 'vitest'
import { settleStrengthAdditions, withoutUsedOvercoming, overcomingPoolLine } from '../strength-additions'
import { isOvercomingIsometric, strengthPatternPools, reservedHeavySlugs } from '../pool'
import { ex } from './fixtures'

const blk = (block_type: string, slugs: string[]) =>
  ({ block_type, exercises: slugs.map((s, i) => ({ exercise_slug: s, order_index: i })) })
const slugs = (b: { exercises: Array<{ exercise_slug: string }> }) => b.exercises.map((e) => e.exercise_slug)
const req = (block_type: string, pattern: string, emphasis: 'heavy' | 'normal', list: string[]) =>
  ({ block_type, pattern, emphasis, slugs: new Set(list) })

const IMTP = 'isometric_mid_thigh_pull'
const META = {
  reservedHeavySlugs: ['conventional_deadlift', 'power_clean', 'back_squat', 'front_squat'],
  familyBySlug: { conventional_deadlift: 'deadlift', sumo_deadlift: 'deadlift', romanian_deadlift: 'deadlift',
    back_squat: 'bilateral_squat', front_squat: 'bilateral_squat', goblet_squat: 'bilateral_squat' },
  overcomingHalf: { [IMTP]: 'lower' as const },
  allowLight: true,
  lightPreferredSlugs: ['single_leg_glute_bridge', 'bulgarian_split_squat'],
}
const LOWER = [req('lower_strength', 'hinge', 'heavy', ['conventional_deadlift', 'power_clean']),
  req('lower_strength', 'knee_dominant', 'normal', ['bulgarian_split_squat', 'leg_press'])]

describe('Leichte Ergänzung im Kraftblock (03.12.)', () => {
  it('ein zweiter Hinge aus einer anderen Familie bleibt (Hip Thrust nach Deadlift)', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])]
    expect(settleStrengthAdditions(blocks, { lower_strength: [] }, LOWER, META)).toEqual([])
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])
  })
  it('eine Variante derselben Familie wird ersetzt (RDL nach Deadlift, auch leicht)', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'romanian_deadlift'])]
    const pools = { lower_strength: ['sumo_deadlift', 'power_clean', 'bulgarian_split_squat', 'nordic_hamstring_curl'] }
    const notes = settleStrengthAdditions(blocks, pools, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'nordic_hamstring_curl'])
    expect(notes).toHaveLength(1)
  })
  it('eine für den schweren Slot reservierte Übung ist keine Ergänzung', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'power_clean'])]
    settleStrengthAdditions(blocks, { lower_strength: ['hip_thrust'] }, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])
  })
  it('gibt der Pool nichts anderes her, entfällt die Ergänzung', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'sumo_deadlift'])]
    settleStrengthAdditions(blocks, { lower_strength: ['romanian_deadlift', 'power_clean'] }, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat'])
    expect(blocks[0].exercises.map((e) => e.order_index)).toEqual([0, 1])
  })
  it('einbeinige Variante ist eine eigene Familie (18.12.: SL RDL nach Deadlift bleibt)', () => {
    // prepare-v2 liefert für einseitige Übungen dayFamily → 'deadlift:einseitig'.
    const meta = { ...META, familyBySlug: { ...META.familyBySlug, sl_romanian_deadlift: 'deadlift:einseitig' } }
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'sl_romanian_deadlift'])]
    expect(settleStrengthAdditions(blocks, { lower_strength: [] }, LOWER, meta)).toEqual([])
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'sl_romanian_deadlift'])
  })
  it('ohne Spalte entscheidet weiter der Name (Equipment-Variante)', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'dumbbell_bulgarian_split_squat'])]
    settleStrengthAdditions(blocks, { lower_strength: ['hip_thrust'] }, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])
  })
  it('Übungen verschiedener Familien mit gleichem Grundwort bleiben (Split Squat nach Front Squat)', () => {
    const reqs = [req('lower_strength', 'knee_dominant', 'heavy', ['front_squat', 'back_squat']),
      req('lower_strength', 'hinge', 'normal', ['hip_thrust'])]
    const blocks = [blk('lower_strength', ['front_squat', 'hip_thrust', 'bulgarian_split_squat'])]
    expect(settleStrengthAdditions(blocks, { lower_strength: [] }, reqs, META)).toEqual([])
    expect(slugs(blocks[0])).toEqual(['front_squat', 'hip_thrust', 'bulgarian_split_squat'])
  })
  it('kurze Session: keine Ergänzung, auch keine Isometrie', () => {
    const blocks = [blk('lower_strength', [IMTP, 'conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])]
    settleStrengthAdditions(blocks, { lower_strength: [] }, LOWER, { ...META, allowLight: false })
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat'])
  })
  it('höchstens eine Ergänzung je Block — die Isometrie hat Vorrang', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust', IMTP])]
    settleStrengthAdditions(blocks, { lower_strength: [] }, LOWER, META)
    expect(slugs(blocks[0])).toEqual([IMTP, 'conventional_deadlift', 'bulgarian_split_squat'])
  })
  it('andere Blöcke bleiben unberührt', () => {
    const blocks = [blk('accessory', ['hip_thrust', 'calf_raise'])]
    expect(settleStrengthAdditions(blocks, {}, [], { ...META, allowLight: false })).toEqual([])
    expect(slugs(blocks[0])).toEqual(['hip_thrust', 'calf_raise'])
  })
})

describe('Leichte Ergänzung ist ab 75 min eine Code-Regel (03.12.)', () => {
  const pools = { lower_strength: ['conventional_deadlift', 'romanian_deadlift', 'hip_thrust', 'single_leg_glute_bridge', 'leg_press'] }
  it('wählt das Modell keine, setzt der Code eine ein — bevorzugt einbeinig, ans Ende', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat'])]
    const notes = settleStrengthAdditions(blocks, pools, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'single_leg_glute_bridge'])
    expect(blocks[0].exercises.map((e) => e.order_index)).toEqual([0, 1, 2])
    expect(notes).toHaveLength(1)
  })
  it('ohne einbeinige Übung im Pool die erste erlaubte', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat'])]
    settleStrengthAdditions(blocks, { lower_strength: ['romanian_deadlift', 'hip_thrust'] }, LOWER, META)
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])
  })
  it('eingesetzt wird nur, was als Ergänzung taugt (keine Aktivierungs-Übung)', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat'])]
    settleStrengthAdditions(blocks, { lower_strength: ['single_leg_glute_bridge', 'hip_thrust'] }, LOWER, { ...META, lightCandidateSlugs: ['hip_thrust'] })
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat', 'hip_thrust'])
  })
  it('ein Block ohne schweres Muster bekommt keine Ergänzung — auch keine Isometrie', () => {
    const reqs = [req('lower_strength', 'hinge', 'normal', ['romanian_deadlift'])]
    const blocks = [blk('lower_strength', [IMTP, 'romanian_deadlift', 'hip_thrust'])]
    settleStrengthAdditions(blocks, pools, reqs, META)
    expect(slugs(blocks[0])).toEqual(['romanian_deadlift'])
  })
  it('unter 75 min wird nichts eingesetzt', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', 'bulgarian_split_squat'])]
    settleStrengthAdditions(blocks, pools, LOWER, { ...META, allowLight: false })
    expect(slugs(blocks[0])).toEqual(['conventional_deadlift', 'bulgarian_split_squat'])
  })
})

describe('Überwindende Isometrie: ausgenommen, aber immer zuerst im Kraftblock', () => {
  const reqs = [req('lower_strength', 'hinge', 'heavy', ['conventional_deadlift', 'sumo_deadlift'])]
  it('bleibt neben der schweren Übung desselben Musters und rückt an Position 1', () => {
    const blocks = [blk('lower_strength', ['conventional_deadlift', IMTP])]
    settleStrengthAdditions(blocks, { lower_strength: ['conventional_deadlift', IMTP] }, reqs, META)
    expect(slugs(blocks[0])).toEqual([IMTP, 'conventional_deadlift'])
    expect(blocks[0].exercises.map((e) => e.order_index)).toEqual([0, 1])
  })
  it('höchstens eine je Körperhälfte in der Session', () => {
    const meta = { ...META, overcomingHalf: { [IMTP]: 'lower' as const, isometric_squat_pin: 'lower' as const, isometric_bench_pin: 'upper' as const } }
    const blocks = [blk('lower_strength', ['conventional_deadlift', IMTP, 'isometric_squat_pin']), blk('upper_strength', ['bench_press', 'isometric_bench_pin'])]
    const all = [...reqs, req('upper_strength', 'push_horizontal', 'heavy', ['bench_press'])]
    settleStrengthAdditions(blocks, {}, all, meta)
    expect(slugs(blocks[0])).toEqual([IMTP, 'conventional_deadlift'])
    expect(slugs(blocks[1])).toEqual(['isometric_bench_pin', 'bench_press'])
  })
})

describe('Überwindende Isometrie: höchstens einmal je Körperhälfte pro Woche', () => {
  const half = { [IMTP]: 'lower' as const, isometric_squat_pin: 'lower' as const, isometric_bench_pin: 'upper' as const }
  it('nach einer Unterkörper-Isometrie fallen alle Unterkörper-Isometrien aus den Pools', () => {
    const pools = { lower_strength: ['front_squat', 'isometric_squat_pin', IMTP], upper_strength: ['bench_press', 'isometric_bench_pin'] }
    expect(withoutUsedOvercoming(pools, half, ['conventional_deadlift', IMTP])).toEqual({
      lower_strength: ['front_squat'], upper_strength: ['bench_press', 'isometric_bench_pin'],
    })
  })
  it('ohne verbrauchte Isometrie bleiben die Pools, wie sie sind', () => {
    const pools = { lower_strength: ['front_squat', IMTP] }
    expect(withoutUsedOvercoming(pools, half, ['conventional_deadlift'])).toBe(pools)
  })
})

describe('Überwindende Isometrie füllt keinen Muster-Slot', () => {
  const iso = ex({ slug: IMTP, strength_pattern: 'hinge', isometric_type: 'overcoming', intensity_score: 9 })
  const dl = ex({ slug: 'conventional_deadlift', strength_pattern: 'hinge', intensity_score: 9 })
  const rdl = ex({ slug: 'romanian_deadlift', strength_pattern: 'hinge', intensity_score: 8 })
  const sumo = ex({ slug: 'sumo_deadlift', strength_pattern: 'hinge', intensity_score: 8 })

  it('isOvercomingIsometric erkennt nur die überwindende Art', () => {
    expect(isOvercomingIsometric(iso)).toBe(true)
    expect(isOvercomingIsometric(ex({ slug: 'wall_sit', isometric_type: 'yielding' }))).toBe(false)
    expect(isOvercomingIsometric(dl)).toBe(false)
  })
  it('steht in keinem Muster-Pool', () => {
    const pools = strengthPatternPools([iso, dl, rdl] as any, [{ pattern: 'hinge' }])
    expect(pools.get('hinge')!.map((e: any) => e.slug)).toEqual(['conventional_deadlift', 'romanian_deadlift'])
  })
  it('zählt nicht zu den Kandidaten des schweren Slots', () => {
    const reserved = reservedHeavySlugs([[{ pattern: 'hinge', emphasis: 'heavy', pool: [iso, dl, rdl, sumo] as any }]])
    expect(reserved.get('hinge')!.has(IMTP)).toBe(false)
    expect(reserved.get('hinge')!.has('conventional_deadlift')).toBe(true)
  })
  it('die Pool-Zeile nennt sie dem Modell als eigene Gruppe', () => {
    expect(overcomingPoolLine(['conventional_deadlift', IMTP], { [IMTP]: 'lower' }, { [IMTP]: 'duration' }))
      .toBe(`isometrisch gegen festen Widerstand (optionale Ergänzung, dann als erste Übung): [${IMTP} (s)]`)
    expect(overcomingPoolLine(['conventional_deadlift'], { [IMTP]: 'lower' }, {})).toBeNull()
  })
})
