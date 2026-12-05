import { describe, it, expect } from 'vitest'
import { applyWeekVariation, dedupeWithinBlocks, exerciseFamily, movementFamily, usedSlugsFromSummaries, type PlyoMeta } from '../week-variation'
import { getScheduledDates } from '../../../activities/save-plan'

type Req = { block_type: string; pattern: string; emphasis: 'heavy' | 'normal'; slugs: string[]; planeFocus?: 'frontal' | 'transverse'; planeSlugs?: string[]; fullSlugs?: string[] }
const req = (block_type: string, pattern: string, slugs: string[], emphasis: 'heavy' | 'normal' = 'normal', extra: Partial<Req> = {}): Req =>
  ({ block_type, pattern, emphasis, slugs, ...extra })

describe('exerciseFamily: Varianten derselben Übung', () => {
  it('Equipment-Varianten teilen sich eine Familie', () => {
    expect(exerciseFamily('dumbbell_curtsy_lunge')).toBe('curtsy_lunge')
    expect(exerciseFamily('kettlebell_curtsy_lunge')).toBe('curtsy_lunge')
    expect(exerciseFamily('landmine_curtsy_lunge')).toBe('curtsy_lunge')
    expect(exerciseFamily('curtsy_lunge')).toBe('curtsy_lunge')
    expect(exerciseFamily('weighted_pull_up')).toBe(exerciseFamily('pull_up'))
    expect(exerciseFamily('banded_romanian_deadlift')).toBe(exerciseFamily('romanian_deadlift'))
  })
  it('Griff-Varianten teilen sich eine Familie (02.12.)', () => {
    expect(exerciseFamily('wide_grip_seated_cable_row')).toBe(exerciseFamily('seated_cable_row'))
    expect(exerciseFamily('close_grip_lat_pulldown')).toBe(exerciseFamily('lat_pulldown'))
    expect(exerciseFamily('wide_grip_push_up')).toBe(exerciseFamily('push_up'))
    expect(exerciseFamily('neutral_grip_pull_up')).toBe(exerciseFamily('pull_up'))
  })
  it('„wide" oder „close" ohne „grip" ist keine Griff-Variante', () => {
    expect(exerciseFamily('wide_stance_squat')).toBe('wide_stance_squat')
    expect(exerciseFamily('grip_trainer')).toBe('grip_trainer')
  })
  it('verschiedene Übungen desselben Musters bleiben verschieden', () => {
    const squats = ['front_squat', 'back_squat', 'goblet_squat', 'bulgarian_split_squat'].map(exerciseFamily)
    expect(new Set(squats).size).toBe(4)
    expect(exerciseFamily('bench_press')).not.toBe(exerciseFamily('incline_bench_press'))
  })
  it('ein Slug nur aus Equipment-Wörtern bleibt, wie er ist', () => {
    expect(exerciseFamily('barbell')).toBe('barbell')
  })
})

describe('usedSlugsFromSummaries', () => {
  it('nimmt Kraft, Accessory, Optional, Core und Plyo — nicht Warm-up, Cooldown, Sprint', () => {
    const used = usedSlugsFromSummaries([{ blocks: [
      { block_type: 'warmup', exercises: [{ slug: 'hip_cars' }] },
      { block_type: 'plyo', exercises: [{ slug: 'box_jump' }] },
      { block_type: 'lower_strength', exercises: [{ slug: 'front_squat' }] },
      { block_type: 'upper_strength', exercises: [{ slug: 'bench_press' }] },
      { block_type: 'core', exercises: [{ slug: 'pallof_press' }] },
      { block_type: 'accessory', exercises: [{ slug: 'calf_raise' }] },
      { block_type: 'optional', exercises: [{ slug: 'biceps_curl' }] },
      { block_type: 'sprint', exercises: [{ slug: 'sprint_10m' }] },
      { block_type: 'cooldown', exercises: [{ slug: 'childs_pose' }] },
    ] }])
    expect(used.sort()).toEqual(['bench_press', 'biceps_curl', 'box_jump', 'calf_raise', 'front_squat', 'pallof_press'])
  })
})

describe('applyWeekVariation: Kraft', () => {
  const base = {
    pools: { lower_strength: ['front_squat', 'back_squat', 'bulgarian_split_squat', 'romanian_deadlift'] },
    patternReqs: [req('lower_strength', 'knee_dominant', ['front_squat', 'back_squat', 'bulgarian_split_squat'], 'heavy')],
  }

  it('keine doppelte Hauptübung in der Woche, wenn Alternativen existieren — auch im schweren Slot', () => {
    const r = applyWeekVariation({ ...base, usedSlugs: ['front_squat'] })
    expect(r.patternReqs[0].slugs).toEqual(['back_squat', 'bulgarian_split_squat'])
    expect(r.pools.lower_strength).toEqual(['back_squat', 'bulgarian_split_squat', 'romanian_deadlift'])
    expect(r.notes).toEqual([])
  })
  it('Familien-Varianten gelten als Doppelung', () => {
    const r = applyWeekVariation({
      pools: { lower_strength: ['dumbbell_curtsy_lunge', 'kettlebell_curtsy_lunge', 'lateral_step_up'] },
      patternReqs: [req('lower_strength', 'knee_dominant', ['dumbbell_curtsy_lunge', 'kettlebell_curtsy_lunge', 'lateral_step_up'])],
      usedSlugs: ['landmine_curtsy_lunge'],
    })
    expect(r.patternReqs[0].slugs).toEqual(['lateral_step_up'])
    expect(r.pools.lower_strength).toEqual(['lateral_step_up'])
  })
  it('Sicherheitsnetz: bleibt für ein Muster nichts übrig, darf wiederholt werden — mit Notiz', () => {
    // Home-Equipment: nur eine Hinge-Übung im Pool
    const r = applyWeekVariation({
      pools: { lower_strength: ['banded_romanian_deadlift', 'banded_squat', 'bodyweight_squat'] },
      patternReqs: [
        req('lower_strength', 'hinge', ['banded_romanian_deadlift']),
        req('lower_strength', 'knee_dominant', ['banded_squat', 'bodyweight_squat']),
      ],
      usedSlugs: ['banded_romanian_deadlift', 'banded_squat'],
    })
    expect(r.patternReqs[0].slugs).toEqual(['banded_romanian_deadlift'])
    // banded_squat und bodyweight_squat sind eine Familie → auch hier Wiederholung
    expect(r.patternReqs[1].slugs).toEqual(['banded_squat', 'bodyweight_squat'])
    expect(r.pools.lower_strength).toEqual(['banded_romanian_deadlift', 'banded_squat', 'bodyweight_squat'])
    expect(r.notes).toHaveLength(2)
    expect(r.notes[0]).toContain('hinge')
  })
  it('der Block-Pool behält, was ein Muster per Sicherheitsnetz wiederholen darf', () => {
    const r = applyWeekVariation({
      pools: { lower_strength: ['romanian_deadlift', 'front_squat', 'back_squat'] },
      patternReqs: [
        req('lower_strength', 'hinge', ['romanian_deadlift']),
        req('lower_strength', 'knee_dominant', ['front_squat', 'back_squat']),
      ],
      usedSlugs: ['romanian_deadlift', 'front_squat'],
    })
    expect(r.pools.lower_strength).toEqual(['romanian_deadlift', 'back_squat'])
  })
  it('fällt die Ebenen-Übung weg, verschwindet auch die Ebenen-Ansage', () => {
    const r = applyWeekVariation({
      pools: { lower_strength: ['lateral_step_up', 'front_squat', 'back_squat'] },
      patternReqs: [req('lower_strength', 'knee_dominant', ['lateral_step_up', 'front_squat', 'back_squat'], 'normal',
        { planeFocus: 'frontal', planeSlugs: ['lateral_step_up'] })],
      usedSlugs: ['lateral_step_up'],
    })
    expect(r.patternReqs[0].slugs).toEqual(['front_squat', 'back_squat'])
    expect(r.patternReqs[0].planeFocus).toBeUndefined()
    expect(r.patternReqs[0].planeSlugs).toBeUndefined()
  })
  it('ohne Vorgänger-Sessions bleibt alles, wie es ist', () => {
    const r = applyWeekVariation({ ...base, usedSlugs: [] })
    expect(r.pools).toEqual(base.pools)
    expect(r.patternReqs).toEqual(base.patternReqs)
  })
  it('verändert die Eingabe nicht', () => {
    const snapshot = JSON.stringify(base)
    applyWeekVariation({ ...base, usedSlugs: ['front_squat'] })
    expect(JSON.stringify(base)).toBe(snapshot)
  })
})

describe('applyWeekVariation: Accessory, Optional, Core', () => {
  it('Doppelung über Blockgrenzen wird verhindert (Kraft am Montag → Accessory am Freitag)', () => {
    const r = applyWeekVariation({
      pools: { accessory: ['hip_thrust', 'copenhagen_hip_adduction'], optional: ['dumbbell_biceps_curl', 'cable_triceps_pushdown'] },
      patternReqs: [],
      usedSlugs: ['machine_hip_thrust', 'barbell_biceps_curl'],
    })
    expect(r.pools.accessory).toEqual(['copenhagen_hip_adduction'])
    expect(r.pools.optional).toEqual(['cable_triceps_pushdown'])
  })
  it('Core: gleiche Regel, mit Sicherheitsnetz', () => {
    const varied = applyWeekVariation({ pools: { core: ['pallof_press', 'ab_wheel_rollout'] }, patternReqs: [], usedSlugs: ['pallof_press'] })
    expect(varied.pools.core).toEqual(['ab_wheel_rollout'])
    const thin = applyWeekVariation({ pools: { core: ['pallof_press'] }, patternReqs: [], usedSlugs: ['pallof_press'] })
    expect(thin.pools.core).toEqual(['pallof_press'])
    expect(thin.notes).toHaveLength(1)
  })
  it('Warm-up, Cooldown und Sprint bleiben unberührt', () => {
    const pools = { warmup: ['hip_cars'], cooldown: ['childs_pose'], sprint: ['sprint_10m'] }
    const r = applyWeekVariation({ pools, patternReqs: [], usedSlugs: ['hip_cars', 'childs_pose', 'sprint_10m'] })
    expect(r.pools).toEqual(pools)
  })
})

describe('applyWeekVariation: Nachrücken aus dem vollen Tages-Pool', () => {
  // Die Fenster (4 Übungen) sind nur ein rotierender Ausschnitt — ist ein
  // Fenster verbraucht, heißt das nicht, dass der Katalog nichts mehr hergibt.
  it('Accessory: verbrauchtes Fenster wird aus dem vollen Pool aufgefüllt statt wiederholt', () => {
    const r = applyWeekVariation({
      pools: { accessory: ['banded_hip_thrust', 'dumbbell_single_leg_calf_raise'] }, patternReqs: [],
      usedSlugs: ['banded_hip_thrust', 'dumbbell_single_leg_calf_raise'],
      fullPools: { accessory: ['banded_hip_thrust', 'copenhagen_hip_adduction', 'dumbbell_single_leg_calf_raise', 'tibialis_raise', 'cable_hip_abduction'] },
    })
    expect(r.pools.accessory).toEqual(['copenhagen_hip_adduction', 'tibialis_raise'])
    expect(r.notes).toEqual([])
  })
  it('bleibt nur eine frische Übung im Fenster, kommt eine zweite aus dem vollen Pool dazu', () => {
    const r = applyWeekVariation({
      pools: { optional: ['hammer_curl', 'banded_lateral_raise'] }, patternReqs: [], usedSlugs: ['dumbbell_lateral_raise'],
      fullPools: { optional: ['banded_lateral_raise', 'cable_triceps_pushdown', 'hammer_curl'] },
    })
    expect(r.pools.optional).toEqual(['hammer_curl', 'cable_triceps_pushdown'])
  })
  it('gibt auch der volle Pool nichts her, greift das Sicherheitsnetz', () => {
    const r = applyWeekVariation({
      pools: { accessory: ['banded_hip_thrust'] }, patternReqs: [], usedSlugs: ['hip_thrust'],
      fullPools: { accessory: ['banded_hip_thrust', 'machine_hip_thrust'] },
    })
    expect(r.pools.accessory).toEqual(['banded_hip_thrust'])
    expect(r.notes).toHaveLength(1)
  })
  it('Kraftmuster: verbrauchtes Fenster wird aus dem vollen Muster-Pool aufgefüllt', () => {
    const r = applyWeekVariation({
      pools: { lower_strength: ['front_squat', 'back_squat'] },
      patternReqs: [req('lower_strength', 'knee_dominant', ['front_squat', 'back_squat'], 'heavy',
        { fullSlugs: ['back_squat', 'front_squat', 'goblet_squat', 'bulgarian_split_squat', 'reverse_lunge'] })],
      usedSlugs: ['front_squat', 'back_squat'],
    })
    expect(r.patternReqs[0].slugs).toEqual(['goblet_squat', 'bulgarian_split_squat'])
    expect(r.pools.lower_strength).toEqual(['goblet_squat', 'bulgarian_split_squat'])
    expect(r.notes).toEqual([])
  })
  it('Kraftmuster ohne frische Übung im vollen Pool → Wiederholung mit Notiz', () => {
    const r = applyWeekVariation({
      pools: { lower_strength: ['banded_romanian_deadlift'] },
      patternReqs: [req('lower_strength', 'hinge', ['banded_romanian_deadlift'], 'normal', { fullSlugs: ['banded_romanian_deadlift'] })],
      usedSlugs: ['banded_romanian_deadlift'],
    })
    expect(r.patternReqs[0].slugs).toEqual(['banded_romanian_deadlift'])
    expect(r.notes).toHaveLength(1)
  })
})

describe('applyWeekVariation: Plyo', () => {
  const plyoMeta: PlyoMeta = {
    box_jump: { slot: 'explosive', direction: 'vertical' },
    squat_jump: { slot: 'explosive', direction: 'vertical' },
    broad_jump: { slot: 'explosive', direction: 'horizontal' },
    skater_jump_to_stick: { slot: 'landing', direction: 'lateral' },
    lateral_hop_and_stick: { slot: 'landing', direction: 'lateral' },
    depth_jump: { slot: 'reactive', direction: 'vertical' },
  }
  const pool = Object.keys(plyoMeta)

  it('schließt aus, wenn eine Alternative mit gleichem Slot UND gleicher Richtung bleibt', () => {
    const r = applyWeekVariation({ pools: { plyo: pool }, patternReqs: [], usedSlugs: ['box_jump', 'skater_jump_to_stick'], plyoMeta })
    expect(r.pools.plyo).toEqual(['squat_jump', 'broad_jump', 'lateral_hop_and_stick', 'depth_jump'])
  })
  it('Wiederholung erlaubt, wenn keine Alternative mit gleichem Slot und gleicher Richtung existiert', () => {
    const r = applyWeekVariation({ pools: { plyo: pool }, patternReqs: [], usedSlugs: ['broad_jump', 'depth_jump'], plyoMeta })
    expect(r.pools.plyo).toEqual(pool)
  })
  it('gleicher Slot, andere Richtung zählt nicht als Alternative', () => {
    const r = applyWeekVariation({
      pools: { plyo: ['broad_jump', 'box_jump'] }, patternReqs: [], usedSlugs: ['broad_jump'], plyoMeta,
    })
    expect(r.pools.plyo).toEqual(['broad_jump', 'box_jump'])
  })
  it('sind alle Übungen eines Slots und einer Richtung verbraucht, bleiben sie wählbar', () => {
    const r = applyWeekVariation({ pools: { plyo: pool }, patternReqs: [], usedSlugs: ['box_jump', 'squat_jump'], plyoMeta })
    expect(r.pools.plyo).toEqual(pool)
  })
  it('steht die Alternative nur im vollen Tages-Pool (nicht im Fenster), rückt sie an die Stelle der verbrauchten', () => {
    // Fenster des Tages ohne zweite explosive/horizontale Übung — der volle Pool hat eine.
    const fullMeta: PlyoMeta = { ...plyoMeta, bounding: { slot: 'explosive', direction: 'horizontal' } }
    const r = applyWeekVariation({
      pools: { plyo: ['broad_jump', 'box_jump', 'depth_jump'] }, patternReqs: [], usedSlugs: ['broad_jump'],
      plyoMeta: fullMeta, fullPools: { plyo: ['broad_jump', 'bounding', 'box_jump', 'squat_jump', 'depth_jump'] },
    })
    expect(r.pools.plyo).toEqual(['bounding', 'box_jump', 'depth_jump'])
  })
  it('eine nachgerückte Alternative kommt nicht doppelt ins Fenster', () => {
    const fullMeta: PlyoMeta = { ...plyoMeta, tuck_jump: { slot: 'explosive', direction: 'vertical' } }
    const r = applyWeekVariation({
      pools: { plyo: ['box_jump', 'squat_jump', 'depth_jump'] }, patternReqs: [], usedSlugs: ['box_jump', 'squat_jump'],
      plyoMeta: fullMeta, fullPools: { plyo: ['box_jump', 'squat_jump', 'tuck_jump', 'depth_jump'] },
    })
    expect(r.pools.plyo).toEqual(['tuck_jump', 'depth_jump'])
  })
  it('auch der volle Tages-Pool ohne Alternative → Wiederholung erlaubt', () => {
    const r = applyWeekVariation({
      pools: { plyo: ['broad_jump', 'box_jump'] }, patternReqs: [], usedSlugs: ['broad_jump'],
      plyoMeta, fullPools: { plyo: ['broad_jump', 'box_jump', 'squat_jump', 'depth_jump'] },
    })
    expect(r.pools.plyo).toEqual(['broad_jump', 'box_jump'])
  })
  it('ohne Plyo-Metadaten (Alt-Payload) wird im Plyo-Block nichts ausgeschlossen', () => {
    const r = applyWeekVariation({ pools: { plyo: pool }, patternReqs: [], usedSlugs: ['box_jump'] })
    expect(r.pools.plyo).toEqual(pool)
  })
})

describe('4-Wochen-Vorlage: die Woche wird unverändert auf die Termine ausgerollt', () => {
  const currentMonday = new Date('2026-11-30T00:00:00Z')
  const nextMonday = new Date('2026-12-07T00:00:00Z')

  it('ein Termin je Woche am selben Wochentag, vier volle Wochen', () => {
    // heute Mittwoch (3), Session am Montag (1) → diese Woche vorbei, dann 4 Montage
    const dates = getScheduledDates(1, 3, currentMonday, nextMonday).map((d) => d.toISOString().slice(0, 10))
    expect(dates).toEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'])
  })
  it('liegt der Wochentag noch vor uns, kommt die laufende Woche dazu', () => {
    const dates = getScheduledDates(5, 3, currentMonday, nextMonday).map((d) => d.toISOString().slice(0, 10))
    expect(dates).toEqual(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25', '2027-01-01'])
    expect(new Set(dates.map((d) => new Date(d).getUTCDay()))).toEqual(new Set([5]))
  })
})

describe('Keine zwei Varianten derselben Bewegung in einem Block (03.12.: Cable Chop + Half-Kneeling KB Chops)', () => {
  const blk = (block_type: string, slugs: string[]) => ({ block_type, exercises: slugs.map((s, i) => ({ exercise_slug: s, order_index: i })) })
  const slugsOf = (b: { exercises: Array<{ exercise_slug: string }> }) => b.exercises.map((e) => e.exercise_slug)

  it('movementFamily: Haltung und Mehrzahl ändern die Bewegung nicht', () => {
    expect(movementFamily('half_kneeling_kb_chops')).toBe(movementFamily('cable_chop'))
    expect(movementFamily('split_stance_landmine_press')).toBe(movementFamily('landmine_press'))
    expect(movementFamily('seated_leg_curl')).toBe(movementFamily('lying_leg_curl'))
    expect(movementFamily('overhead_press')).not.toBe(movementFamily('bench_press'))
    expect(movementFamily('dead_bug')).not.toBe(movementFamily('bird_dog'))
    expect(movementFamily('standing')).toBe('standing')
    expect(movementFamily('split_squat')).not.toBe(movementFamily('bodyweight_squat'))
  })
  it('die zweite Variante wird durch eine andere Übung aus dem Block-Pool ersetzt', () => {
    const blocks = [blk('core', ['cable_chop', 'half_kneeling_kb_chops'])]
    const notes = dedupeWithinBlocks(blocks, { core: ['cable_chop', 'half_kneeling_kb_chops', 'dead_bug', 'pallof_press'] }, [])
    expect(slugsOf(blocks[0])).toEqual(['cable_chop', 'dead_bug'])
    expect(notes).toHaveLength(1)
  })
  it('der Ersatz steht weder schon in der Session noch ist er selbst eine Variante', () => {
    const blocks = [blk('core', ['cable_chop', 'half_kneeling_kb_chops']), blk('accessory', ['dead_bug'])]
    dedupeWithinBlocks(blocks, { core: ['banded_chop', 'dead_bug', 'pallof_press'] }, [])
    expect(slugsOf(blocks[0])).toEqual(['cable_chop', 'pallof_press'])
  })
  it('im Kraftblock kommt der Ersatz aus demselben Muster', () => {
    const blocks = [blk('upper_strength', ['seated_cable_row', 'wide_grip_seated_cable_row', 'bench_press'])]
    dedupeWithinBlocks(blocks, { upper_strength: ['bench_press', 'overhead_press', 'seated_cable_row', 'wide_grip_seated_cable_row', 'pendlay_row'] }, [
      { block_type: 'upper_strength', slugs: ['seated_cable_row', 'wide_grip_seated_cable_row', 'pendlay_row'] },
      { block_type: 'upper_strength', slugs: ['bench_press', 'overhead_press'] },
    ])
    expect(slugsOf(blocks[0])).toEqual(['seated_cable_row', 'pendlay_row', 'bench_press'])
  })
  it('gibt der Pool nichts anderes her, bleibt die Übung stehen', () => {
    const blocks = [blk('core', ['cable_chop', 'half_kneeling_kb_chops'])]
    expect(dedupeWithinBlocks(blocks, { core: ['cable_chop', 'half_kneeling_kb_chops'] }, [])).toEqual([])
    expect(slugsOf(blocks[0])).toEqual(['cable_chop', 'half_kneeling_kb_chops'])
  })
  it('Warm-up und Cooldown bleiben unberührt; verschiedene Bewegungen auch', () => {
    const blocks = [blk('warmup', ['leg_swing', 'banded_leg_swing']), blk('core', ['dead_bug', 'cable_chop'])]
    expect(dedupeWithinBlocks(blocks, { warmup: ['hip_cars'], core: ['pallof_press'] }, [])).toEqual([])
    expect(slugsOf(blocks[0])).toEqual(['leg_swing', 'banded_leg_swing'])
    expect(slugsOf(blocks[1])).toEqual(['dead_bug', 'cable_chop'])
  })
})
