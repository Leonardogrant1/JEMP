import { describe, it, expect } from 'vitest'
import { selectPlan, type PreviousPlan, type SelectInput } from '../select'
import { exerciseFamily } from '../../v2/week-variation'
import type { Selection, Slot, SlotSpec, WeekBlock } from '../types'
import { ex } from './helpers'

function slot(weekBlock: WeekBlock, dayOfWeek: number, blockType: string, index: number, spec: SlotSpec): Slot {
  return { ...spec, key: `${weekBlock}:${dayOfWeek}:${blockType}:${index}`, weekBlock, dayOfWeek, blockType, index }
}

/** Gleiche Slots in A und B. */
function both(dayOfWeek: number, blockType: string, index: number, spec: SlotSpec): Slot[] {
  return [slot('A', dayOfWeek, blockType, index, spec), slot('B', dayOfWeek, blockType, index, spec)]
}

const heavyKnee: SlotSpec = { role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' }
const normalKnee: SlotSpec = { role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal', dimension: 'strength_plane' }
const normalHinge: SlotSpec = { role: 'kraft', pattern: 'hinge', emphasis: 'normal', dimension: 'strength_plane' }

const kraft = (slug: string, pattern: string, over: Parameters<typeof ex>[0] = {}) =>
  ex({ slug, roles: ['kraft'], strength_pattern: pattern, load_class: 2, ...over })

function input(over: Partial<SelectInput> & Pick<SelectInput, 'slots'>): SelectInput {
  return {
    quotaBySlot: new Map(),
    fallbackOrder: () => [],
    poolForDay: () => [],
    planeTargetBySlot: new Map(),
    userId: 'user-1',
    planCount: 1,
    previous: null,
    ...over,
  }
}

const slugs = (sel: Selection[]) => sel.map((s) => s.exercise?.slug ?? null)
const byKey = (sel: Selection[]) => new Map(sel.map((s) => [s.slot.key, s]))

function previousFrom(sel: Selection[], quick: boolean): PreviousPlan {
  const slugBySlotKey: Record<string, string> = {}
  const heavySlugByPattern: Record<string, string> = {}
  for (const s of sel) {
    if (!s.exercise) continue
    slugBySlotKey[s.slot.key] = s.exercise.slug
    if (s.slot.emphasis === 'heavy' && s.slot.pattern) heavySlugByPattern[s.slot.pattern] = s.exercise.slug
  }
  return { quick, slugBySlotKey, heavySlugByPattern }
}

describe('selectPlan', () => {
  it('schwerer Slot in A und B gleich', () => {
    const pool = [
      kraft('back_squat', 'knee_dominant', { heavy_ok: true, load_class: 3, intensity_score: 8 }),
      kraft('front_squat', 'knee_dominant', { heavy_ok: true, load_class: 3, intensity_score: 8 }),
      kraft('safety_squat', 'knee_dominant', { heavy_ok: true, load_class: 3, intensity_score: 8 }),
      kraft('goblet_squat', 'knee_dominant'),
    ]
    const slots = [...both(1, 'lower_strength', 0, heavyKnee), ...both(4, 'lower_strength', 0, heavyKnee)]
    for (let p = 0; p < 6; p++) {
      const { selections } = selectPlan(input({ slots, poolForDay: () => pool, planCount: p }))
      const picked = new Set(slugs(selections))
      expect(picked.size).toBe(1)
      expect(['back_squat', 'front_squat', 'safety_squat']).toContain([...picked][0])
    }
  })

  describe('schwerer Slot an Tagen mit verschiedenen Umgebungen', () => {
    const heavyHinge: SlotSpec = { role: 'kraft', pattern: 'hinge', emphasis: 'heavy' }
    const slots = [...both(1, 'lower_strength', 0, heavyHinge), ...both(4, 'lower_strength', 0, heavyHinge)]
    const deadlift = kraft('barbell_deadlift', 'hinge', { heavy_ok: true, load_class: 3 })
    const trapBar = kraft('trap_bar_deadlift', 'hinge', { heavy_ok: true, load_class: 3 })
    const kbSwing = kraft('kettlebell_swing', 'hinge', { heavy_ok: true })
    const kbRdl = kraft('single_leg_rdl', 'hinge', { heavy_ok: true })
    const goodMorning = kraft('good_morning', 'hinge')
    const gym = [deadlift, trapBar, goodMorning]

    it('Home-Tag ohne heavy_ok-Hinge: Gym-Tag bekommt die Langhantel-Übung, Home-Tag einen normalen Slot mit Note', () => {
      const home = [goodMorning]
      const { selections, notes } = selectPlan(input({ slots, poolForDay: (d) => (d === 1 ? gym : home) }))
      const sel = byKey(selections)
      for (const wb of ['A', 'B']) {
        expect(['barbell_deadlift', 'trap_bar_deadlift']).toContain(sel.get(`${wb}:1:lower_strength:0`)!.exercise!.slug)
        expect(sel.get(`${wb}:4:lower_strength:0`)!.exercise!.slug).toBe('good_morning')
      }
      expect(sel.get('A:1:lower_strength:0')!.exercise).toBe(sel.get('B:1:lower_strength:0')!.exercise)
      // Normale Dosierung statt 3–5 Wdh.: der Slot ist am Home-Tag normal.
      expect(sel.get('A:1:lower_strength:0')!.slot.emphasis).toBe('heavy')
      expect(sel.get('A:4:lower_strength:0')!.slot.emphasis).toBe('normal')
      expect(notes).toEqual(['Tag 4: schwerer Slot hinge ohne heavy_ok → normaler Slot'])
    })

    it('Home-Tag ganz ohne Hinge: Gym-Tag gewählt, Home-Tag gestrichen', () => {
      const { selections, notes } = selectPlan(input({ slots, poolForDay: (d) => (d === 1 ? gym : []) }))
      const sel = byKey(selections)
      expect(sel.get('A:1:lower_strength:0')!.exercise).not.toBeNull()
      expect(sel.get('A:4:lower_strength:0')!.exercise).toBeNull()
      expect(sel.get('B:4:lower_strength:0')!.exercise).toBeNull()
      expect(notes).toEqual([
        'Tag 1, 4: schwerer Slot hinge je Umgebung getrennt gewählt',
        'Tag 4: hinge ohne Kandidaten → gestrichen',
      ])
    })

    it('beide Umgebungen mit eigenen Kandidaten ohne Schnittmenge: je Tag eine Übung, in A und B gleich', () => {
      const home = [kbSwing, kbRdl, goodMorning]
      for (let p = 0; p < 4; p++) {
        const { selections, notes } = selectPlan(input({ slots, poolForDay: (d) => (d === 1 ? gym : home), planCount: p }))
        const sel = byKey(selections)
        const gymPick = sel.get('A:1:lower_strength:0')!.exercise!.slug
        const homePick = sel.get('A:4:lower_strength:0')!.exercise!.slug
        expect(['barbell_deadlift', 'trap_bar_deadlift']).toContain(gymPick)
        expect(['kettlebell_swing', 'single_leg_rdl']).toContain(homePick)
        expect(sel.get('B:1:lower_strength:0')!.exercise!.slug).toBe(gymPick)
        expect(sel.get('B:4:lower_strength:0')!.exercise!.slug).toBe(homePick)
        expect(notes).toEqual(['Tag 1, 4: schwerer Slot hinge je Umgebung getrennt gewählt'])
      }
    })

    it('gemeinsame Kandidatin: eine Übung für alle Tage, keine Note', () => {
      const home = [deadlift, kbSwing]
      const { selections, notes } = selectPlan(input({ slots, poolForDay: (d) => (d === 1 ? gym : home) }))
      expect(new Set(slugs(selections))).toEqual(new Set(['barbell_deadlift']))
      expect(notes).toEqual([])
    })
  })

  describe('Rückfall vor Wiederholung', () => {
    const core = (slug: string, plane: string) => ex({ slug, roles: ['core'], movement_type: plane })
    const sidePlank = core('side_plank', 'frontal')
    const chops = core('half_kneeling_kb_chops', 'transverse')
    const coreSlot = (dow: number, index: number) => slot('A', dow, 'core', index, { role: 'core', dimension: 'core_plane' })
    const fallbackOrder = () => ['frontal', 'transverse', 'sagittal']
    const daySlugs = (sel: Selection[], dow: number) =>
      sel.filter((s) => s.slot.dayOfWeek === dow && s.exercise).map((s) => s.exercise!.slug)

    it('Schlüssel mit nur benutzten Kandidaten: freier Schlüssel statt Wiederholung', () => {
      const pool = [sidePlank, chops, core('turkish_get_up', 'sagittal'), core('dead_bug', 'sagittal')]
      const slots = [coreSlot(3, 0), coreSlot(3, 1), coreSlot(6, 0), coreSlot(6, 1)]
      const quota = new Map(slots.map((s) => [s.key, s.index === 0 ? 'frontal' : 'transverse']))
      const { selections, notes } = selectPlan(input({ slots, poolForDay: () => pool, quotaBySlot: quota, fallbackOrder }))
      expect(daySlugs(selections, 3).sort()).toEqual(['half_kneeling_kb_chops', 'side_plank'])
      expect(daySlugs(selections, 6).sort()).toEqual(['dead_bug', 'turkish_get_up'])
      expect(new Set(slugs(selections)).size).toBe(4)
      expect(notes.some((n) => n.includes('Pool erschöpft'))).toBe(false)
      expect(notes).toContain('Tag 6: core_plane frontal ohne Kandidaten → sagittal')
    })

    it('wirklich erschöpfter Pool: Wiederholung nur an anderem Tag, mit Note; nie zweimal am selben Tag', () => {
      const pool = [sidePlank, chops]
      const slots = [coreSlot(1, 0), coreSlot(1, 1), coreSlot(1, 2), coreSlot(3, 0), coreSlot(3, 1)]
      const quota = new Map(slots.map((s) => [s.key, s.index === 1 ? 'transverse' : 'frontal']))
      const { selections, notes } = selectPlan(input({ slots, poolForDay: () => pool, quotaBySlot: quota, fallbackOrder }))
      const sel = byKey(selections)
      expect(daySlugs(selections, 1).sort()).toEqual(['half_kneeling_kb_chops', 'side_plank'])
      expect(sel.get('A:1:core:2')!.exercise).toBeNull()
      expect(daySlugs(selections, 3).sort()).toEqual(['half_kneeling_kb_chops', 'side_plank'])
      expect(notes).toEqual([
        'Tag 1: A:1:core:2 ohne Kandidaten',
        'Tag 3: core Pool erschöpft → side_plank wiederholt',
        'Tag 3: core Pool erschöpft → half_kneeling_kb_chops wiederholt',
      ])
    })
  })

  it('schwerer Slot ohne heavy_ok-Kandidat: normaler Slot desselben Musters, normal dosiert', () => {
    const pool = [
      kraft('goblet_squat', 'knee_dominant'),
      kraft('split_squat', 'knee_dominant', { light_only: true }),
      kraft('romanian_deadlift', 'hinge', { heavy_ok: true }),
    ]
    const slots = both(5, 'lower_strength', 0, heavyKnee)
    const { selections, notes } = selectPlan(input({ slots, poolForDay: () => pool }))
    // Normaler Slot: auch die nur-leicht-Variante darf (Intensität gedeckelt); B rotiert.
    expect(slugs(selections)).toEqual(['split_squat', 'goblet_squat'])
    expect(selections.every((s) => s.slot.emphasis === 'normal')).toBe(true)
    expect(notes).toEqual(['Tag 5: schwerer Slot knee_dominant ohne heavy_ok → normaler Slot'])
  })

  it('Muster ohne Kandidaten: Slot null, Note gestrichen', () => {
    const pullVertical: SlotSpec = { role: 'kraft', pattern: 'pull_vertical', emphasis: 'normal', dimension: 'strength_plane' }
    const slots = [
      slot('A', 5, 'upper_strength', 0, { role: 'kraft', pattern: 'pull_vertical', emphasis: 'heavy' }),
      slot('A', 5, 'upper_strength', 1, pullVertical),
    ]
    const { selections, notes } = selectPlan(input({ slots, poolForDay: () => [kraft('push_up', 'push')] }))
    expect(slugs(selections)).toEqual([null, null])
    expect(notes).toEqual(['Tag 5: pull_vertical ohne Kandidaten → gestrichen', 'Tag 5: pull_vertical ohne Kandidaten → gestrichen'])
  })

  it('keine Familie doppelt in einer Wochenvorlage', () => {
    // goblet_squat und kettlebell_goblet_squat sind dieselbe Familie (Klasse 2, +30);
    // split_squat ist Klasse 1 (−15) und gewinnt nur, weil die Familie schon vorkommt.
    const pool = [
      kraft('goblet_squat', 'knee_dominant'),
      kraft('kettlebell_goblet_squat', 'knee_dominant'),
      kraft('split_squat', 'knee_dominant', { load_class: 1 }),
    ]
    const slots = [slot('A', 1, 'lower_strength', 0, normalKnee), slot('A', 3, 'lower_strength', 0, normalKnee)]
    const { selections } = selectPlan(input({ slots, poolForDay: () => pool }))
    const families = selections.map((s) => exerciseFamily(s.exercise!.slug))
    expect(new Set(families).size).toBe(2)
    expect(selections[1].exercise!.slug).toBe('split_squat')

    // Ohne Alternative: die Familie darf doppelt vorkommen, statt den Slot leer zu lassen.
    const onlyGoblet = pool.slice(0, 2)
    const relaxed = selectPlan(input({ slots, poolForDay: () => onlyGoblet })).selections
    expect(relaxed.every((s) => s.exercise !== null)).toBe(true)
  })

  it('B vermeidet A, wenn Alternativen da sind', () => {
    const pool = [kraft('romanian_deadlift', 'hinge'), kraft('good_morning', 'hinge')]
    const slots = both(2, 'lower_strength', 0, normalHinge)
    for (let p = 0; p < 6; p++) {
      const { selections } = selectPlan(input({ slots, poolForDay: () => pool, planCount: p }))
      expect(selections[0].exercise!.slug).not.toBe(selections[1].exercise!.slug)
      expect(selections[1].reason).toContain('neu im Block B')
    }
    // Nur eine Kandidatin: B nimmt sie trotzdem.
    const single = selectPlan(input({ slots, poolForDay: () => pool.slice(0, 1) })).selections
    expect(slugs(single)).toEqual(['romanian_deadlift', 'romanian_deadlift'])
  })

  it('Familienregel (18.12.): höchstens eine Übung je Familie und Tag, über Blöcke hinweg', () => {
    const pool = [
      kraft('dumbbell_rdl', 'hinge', { family: 'deadlift' }),
      kraft('banded_romanian_deadlift', 'hinge', { family: 'deadlift' }),
      kraft('sl_romanian_deadlift', 'hinge', { family: 'deadlift', laterality: 'unilateral' }),
    ]
    const a = slot('A', 2, 'lower_strength', 0, normalHinge)
    const b = slot('A', 2, 'lower_strength', 1, normalHinge)
    const { selections } = selectPlan(input({ slots: [a, b], poolForDay: () => pool }))
    const chosen = slugs(selections)
    // Der zweite Platz nimmt die einbeinige Variante (eigene Familie), nie die zweite beidbeinige.
    expect(chosen).toContain('sl_romanian_deadlift')
    expect(chosen.filter((s) => s === 'dumbbell_rdl' || s === 'banded_romanian_deadlift')).toHaveLength(1)
  })

  it('beidbeiniger Platz (20.12.): ohne frische beidbeinige Übung erst frische einbeinige, dann Wiederholung', () => {
    const bilateralHinge: SlotSpec = { ...normalHinge, laterality: 'bilateral' }
    const pool = [
      kraft('banded_romanian_deadlift', 'hinge', { family: 'deadlift', load_class: 1 }),
      kraft('single_leg_hip_thrust', 'hinge', { laterality: 'unilateral', load_class: 1 }),
    ]
    const slots = [slot('A', 1, 'lower_strength', 0, bilateralHinge), slot('A', 3, 'lower_strength', 0, bilateralHinge)]
    const { selections, notes } = selectPlan(input({ slots, poolForDay: () => pool }))
    expect(slugs(selections)).toEqual(['banded_romanian_deadlift', 'single_leg_hip_thrust'])
    expect(notes.some((n) => n.includes('Pool erschöpft'))).toBe(false)
    // Nichts Frisches mehr: dann doch die Wiederholung.
    const three = [...slots, slot('A', 5, 'lower_strength', 0, bilateralHinge)]
    expect(slugs(selectPlan(input({ slots: three, poolForDay: () => pool })).selections)[2]).toBe('banded_romanian_deadlift')
  })

  it('Familienregel: erst andere Power-Art, sonst Platz bewusst weglassen (Hinweis, kein Verstoß)', () => {
    const plyo = (slug: string, power: 'plyometric' | 'ballistic', family = 'plyo_push_up') =>
      ex({ slug, roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_type: 'explosive', plyo_slot: 'explosive', plyo_direction: 'horizontal', power_type: power, family })
    const s0 = slot('A', 3, 'plyo', 0, { role: 'plyo', dimension: 'power_type', plyoVariant: 'upper' })
    const s1 = slot('A', 3, 'plyo', 1, { role: 'plyo', dimension: 'power_type', plyoVariant: 'upper' })
    const base = {
      slots: [s0, s1],
      quotaBySlot: new Map([[s0.key, 'max_jump'], [s1.key, 'max_jump']]),
      fallbackOrder: () => ['max_jump', 'swing'],
    }
    // Zweite Push-up-Variante gesperrt → Ausweichen auf eine andere Power-Art.
    const withSwing = selectPlan(input({ ...base, poolForDay: () => [plyo('clap_push_up', 'plyometric'), plyo('incline_plyo_push_up', 'plyometric'), plyo('med_ball_slam', 'ballistic', 'slam')] }))
    expect(slugs(withSwing.selections).sort()).toEqual(['clap_push_up', 'med_ball_slam'].sort())
    // Gibt es nur dieselbe Familie: Platz weg, Note „weggelassen“ statt „ohne Kandidaten“.
    const only = selectPlan(input({ ...base, poolForDay: () => [plyo('clap_push_up', 'plyometric'), plyo('incline_plyo_push_up', 'plyometric')] }))
    expect(slugs(only.selections).filter(Boolean)).toHaveLength(1)
    expect(only.notes.some((n) => /weggelassen — Familie schon am Tag/.test(n))).toBe(true)
    expect(only.notes.some((n) => /ohne Kandidaten/.test(n))).toBe(false)
  })

  it('Schlüssel ohne Kandidat fällt auf den nächsten Schlüssel', () => {
    const pool = [
      ex({ slug: 'pallof_press', roles: ['core'], movement_type: 'transverse' }),
      ex({ slug: 'dead_bug', roles: ['core'], movement_type: 'sagittal' }),
      ex({ slug: 'nordic_curl', roles: ['accessory'], focus: 'hamstring' }),
    ]
    const coreSlot = slot('A', 2, 'core', 0, { role: 'core', dimension: 'core_plane' })
    const accSlot = slot('A', 2, 'accessory', 0, { role: 'accessory', dimension: 'accessory_focus' })
    const { selections, notes } = selectPlan(input({
      slots: [coreSlot, accSlot],
      poolForDay: () => pool,
      quotaBySlot: new Map([[coreSlot.key, 'frontal'], [accSlot.key, 'nacken']]),
      fallbackOrder: (dim) => (dim === 'core_plane' ? ['frontal', 'sagittal', 'transverse'] : ['nacken']),
    }))
    const sel = byKey(selections)
    expect(sel.get(coreSlot.key)!.exercise!.slug).toBe('dead_bug')
    expect(sel.get(coreSlot.key)!.slot.quotaKey).toBe('sagittal')
    expect(sel.get(coreSlot.key)!.reason).toContain('statt frontal')
    expect(sel.get(accSlot.key)!.exercise!.slug).toBe('nordic_curl')
    expect(sel.get(accSlot.key)!.slot.quotaKey).toBeUndefined()
    expect(notes).toEqual([
      'Tag 2: core_plane frontal ohne Kandidaten → sagittal',
      'Tag 2: accessory_focus nacken ohne Kandidaten → ohne Schlüssel',
    ])
  })

  describe('Power-Block (Spec 5.6)', () => {
    const plyo = (slug: string, power: 'plyometric' | 'ballistic', direction: string, over: Parameters<typeof ex>[0] = {}) =>
      ex({ slug, category_slug: 'lower_body_plyometrics', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: direction, power_type: power, ...over })
    const plyoSlot = (dow: number, index: number) => slot('A', dow, 'plyo', index, {
      role: 'plyo', dimension: 'power_type', softDimension: 'plyo_direction', plyoVariant: 'lower',
    })
    const fallbackOrder = (dim: string) => (dim === 'power_type' ? ['max_jump', 'swing'] : [])

    it('swing ohne Kandidaten (kein Equipment) → Rückfall auf max_jump mit Note', () => {
      const pool = [plyo('box_jump', 'plyometric', 'vertical'), plyo('broad_jump', 'plyometric', 'horizontal')]
      const s = plyoSlot(2, 0)
      const { selections, notes } = selectPlan(input({
        slots: [s], poolForDay: () => pool, fallbackOrder, quotaBySlot: new Map([[s.key, 'swing']]),
      }))
      expect(selections[0].exercise!.power_type).toBe('plyometric')
      expect(selections[0].slot.quotaKey).toBe('max_jump')
      expect(selections[0].reason).toContain('statt swing')
      expect(notes).toEqual(['Tag 2: power_type swing ohne Kandidaten → max_jump'])
    })

    it('Richtung ist nur Bonus: Ziel aus softTargetBySlot gewinnt, fehlt sie, bleibt der Slot gefüllt', () => {
      const pool = [plyo('box_jump', 'plyometric', 'vertical'), plyo('lateral_bound', 'plyometric', 'lateral')]
      const a = plyoSlot(2, 0)
      const b = plyoSlot(4, 0)
      const { selections, notes } = selectPlan(input({
        slots: [a, b], poolForDay: () => pool, fallbackOrder,
        quotaBySlot: new Map([[a.key, 'max_jump'], [b.key, 'max_jump']]),
        softTargetBySlot: new Map([[a.key, 'lateral'], [b.key, 'rotational']]),
      }))
      const sel = byKey(selections)
      expect(sel.get(a.key)!.exercise!.slug).toBe('lateral_bound')
      expect(sel.get(a.key)!.slot.softKey).toBe('lateral')
      expect(sel.get(a.key)!.reason).toContain('Richtung lateral')
      // rotational hat keine Kandidatin: kein Rückfall, keine Note, trotzdem gefüllt.
      expect(sel.get(b.key)!.exercise!.slug).toBe('box_jump')
      expect(notes).toEqual([])
    })

    it('im Sprung-Slot gewinnt keine Klasse-2-Übung nur wegen der Lastklasse', () => {
      const pool = [
        plyo('dumbbell_jump_squat', 'plyometric', 'vertical', { load_class: 2 }),
        plyo('jump_squat', 'plyometric', 'vertical', { load_class: 1 }),
      ]
      const s = plyoSlot(2, 0)
      const winners = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((planCount) => selectPlan(input({
        slots: [s], poolForDay: () => pool, fallbackOrder, planCount, quotaBySlot: new Map([[s.key, 'max_jump']]),
      })).selections[0].exercise!.slug))
      expect(winners).toEqual(new Set(['dumbbell_jump_squat', 'jump_squat']))
    })

    it('Sprung-Platz ohne Kandidaten weicht erst auf die andere Sprung-Art aus, nicht auf den Schwung', () => {
      const pool = [
        plyo('kettlebell_swing', 'ballistic', 'horizontal', { category_slug: 'strength', load_class: 2 }),
        plyo('box_jump', 'plyometric', 'vertical'),
      ]
      const s = plyoSlot(2, 0)
      const { selections, notes } = selectPlan(input({
        slots: [s], poolForDay: () => pool, quotaBySlot: new Map([[s.key, 'quick_feet']]),
        fallbackOrder: (dim) => (dim === 'power_type' ? ['swing', 'quick_feet', 'max_jump'] : []),
      }))
      expect(selections[0].exercise!.slug).toBe('box_jump')
      expect(notes).toEqual(['Tag 2: power_type quick_feet ohne Kandidaten → max_jump'])
    })

    it('Fußarbeit nur mit footworkInPlyo, höchstens einmal je Wochen-Block, nie im einzigen quick_feet-Slot', () => {
      const ladder = plyo('ickey', 'plyometric', 'lateral', { plyo_type: 'submaximal', plyo_slot: 'footwork', category_slug: 'cod' })
      const pogos = plyo('pogos', 'plyometric', 'vertical', { plyo_type: 'submaximal', plyo_slot: 'reactive' })
      const boxJump = plyo('box_jump', 'plyometric', 'vertical')
      const slots = [plyoSlot(1, 0), plyoSlot(3, 0), plyoSlot(5, 0)]
      const quota = new Map(slots.map((s) => [s.key, 'quick_feet']))
      const fb = (dim: string) => (dim === 'power_type' ? ['quick_feet', 'max_jump'] : [])
      let seen = 0
      for (let planCount = 1; planCount <= 8; planCount++) {
        const on = selectPlan(input({ slots, poolForDay: () => [ladder, pogos], quotaBySlot: quota, fallbackOrder: fb, planCount, footworkInPlyo: true }))
        const n = on.selections.filter((s) => s.exercise?.slug === 'ickey').length
        expect(n).toBeLessThanOrEqual(1)
        seen += n
        const off = selectPlan(input({ slots, poolForDay: () => [ladder, pogos], quotaBySlot: quota, fallbackOrder: fb, planCount }))
        expect(off.selections.map((s) => s.exercise?.slug)).not.toContain('ickey')
        // Nur ein quick_feet-Slot: der bleibt für den Hop.
        const single = new Map([[slots[0].key, 'quick_feet'], [slots[1].key, 'max_jump'], [slots[2].key, 'max_jump']])
        const one = selectPlan(input({ slots, poolForDay: () => [ladder, pogos, boxJump], quotaBySlot: single, fallbackOrder: fb, planCount, footworkInPlyo: true }))
        expect(one.selections[0].exercise!.slug).toBe('pogos')
      }
      // Die Regel lässt Fußarbeit auch wirklich zu.
      expect(seen).toBeGreaterThan(0)
    })

    it('Rückfall auf swing: dort zählt die Lastklasse wieder', () => {
      const pool = [
        plyo('kettlebell_swing', 'ballistic', 'horizontal', { category_slug: 'strength', load_class: 2 }),
        plyo('band_swing', 'ballistic', 'horizontal', { category_slug: 'strength', load_class: 1 }),
      ]
      const s = plyoSlot(2, 0)
      for (const planCount of [1, 2, 3, 4, 5]) {
        const { selections, notes } = selectPlan(input({
          slots: [s], poolForDay: () => pool, fallbackOrder, planCount, quotaBySlot: new Map([[s.key, 'max_jump']]),
        }))
        expect(selections[0].exercise!.slug).toBe('kettlebell_swing')
        expect(notes).toEqual(['Tag 2: power_type max_jump ohne Kandidaten → swing'])
      }
    })
  })

  it('ohne jeden Kandidaten: exercise null und Note', () => {
    const coreSlot = slot('A', 5, 'core', 0, { role: 'core', dimension: 'core_plane' })
    const { selections, notes } = selectPlan(input({
      slots: [coreSlot],
      poolForDay: () => [kraft('goblet_squat', 'knee_dominant')],
      quotaBySlot: new Map([[coreSlot.key, 'frontal']]),
      fallbackOrder: () => ['frontal'],
    }))
    expect(selections).toHaveLength(1)
    expect(selections[0].exercise).toBeNull()
    expect(selections[0].candidateCount).toBe(0)
    expect(notes).toEqual(['Tag 5: A:5:core:0 ohne Kandidaten'])
  })

  it('schneller Neustart: normale Slots wechseln, wenn es Alternativen gibt', () => {
    // favorit: +30 Klasse, +10 Sport, +5 Level-Nähe = 45; andere: 30.
    // Regulär (−10) bleibt der Favorit, schneller Neustart (−40) wechselt.
    const pool = [
      kraft('hip_thrust', 'hinge', { preferred: true, min_level: 45, user_level: 60 }),
      kraft('romanian_deadlift', 'hinge', { user_level: 60 }),
    ]
    const slots = [slot('A', 2, 'lower_strength', 0, normalHinge)]
    const first = selectPlan(input({ slots, poolForDay: () => pool })).selections
    expect(first[0].exercise!.slug).toBe('hip_thrust')

    const regular = selectPlan(input({ slots, poolForDay: () => pool, previous: previousFrom(first, false) })).selections
    expect(regular[0].exercise!.slug).toBe('hip_thrust')

    const quick = selectPlan(input({ slots, poolForDay: () => pool, previous: previousFrom(first, true) })).selections
    expect(quick[0].exercise!.slug).toBe('romanian_deadlift')
    expect(quick[0].reason).not.toContain('Neustart')

    // Ohne Alternative bleibt die Übung.
    const alone = selectPlan(input({ slots, poolForDay: () => pool.slice(0, 1), previous: previousFrom(first, true) })).selections
    expect(alone[0].exercise!.slug).toBe('hip_thrust')
  })

  it('schneller Neustart mit gemischten Lastklassen: Klasse-2-Übung aus dem vorigen Plan wechselt trotzdem', () => {
    // Klasse 2 mit −40 = −10 läge noch vor Klasse 1 (−15): ohne Ausschluss bliebe der Slot.
    const pool = [kraft('dumbbell_row', 'pull'), kraft('band_row', 'pull', { load_class: 1 })]
    const slots = [slot('A', 4, 'upper_strength', 0, { role: 'kraft', pattern: 'pull', emphasis: 'normal', dimension: 'strength_plane' })]
    const previous = (quick: boolean): PreviousPlan => ({ quick, slugBySlotKey: { [slots[0].key]: 'dumbbell_row' }, heavySlugByPattern: {} })

    const quick = selectPlan(input({ slots, poolForDay: () => pool, previous: previous(true) })).selections
    expect(quick[0].exercise!.slug).toBe('band_row')
    expect(quick[0].candidateCount).toBe(2)

    const regular = selectPlan(input({ slots, poolForDay: () => pool, previous: previous(false) })).selections
    expect(regular[0].exercise!.slug).toBe('dumbbell_row')
  })

  it('schneller Neustart mit nur einem heavy_ok-Kandidaten: schwerer Slot bleibt', () => {
    const backSquat = kraft('back_squat', 'knee_dominant', { heavy_ok: true, load_class: 3, intensity_score: 9 })
    const frontSquat = kraft('front_squat', 'knee_dominant', { heavy_ok: true, load_class: 3, intensity_score: 5 })
    const goblet = kraft('goblet_squat', 'knee_dominant')
    const slots = both(1, 'lower_strength', 0, heavyKnee)
    const previous: PreviousPlan = { quick: true, slugBySlotKey: {}, heavySlugByPattern: { knee_dominant: 'back_squat' } }

    const one = selectPlan(input({ slots, poolForDay: () => [backSquat, goblet], previous })).selections
    expect(slugs(one)).toEqual(['back_squat', 'back_squat'])

    // Gegenprobe: mit zwei heavy_ok-Kandidaten wechselt er, obwohl back_squat intensiver ist.
    const two = selectPlan(input({ slots, poolForDay: () => [backSquat, frontSquat, goblet], previous })).selections
    expect(slugs(two)).toEqual(['front_squat', 'front_squat'])
    // Regulär bleibt die intensivere (30 + 27 − 10 = 47 gegen 30 + 15 = 45).
    const reg = selectPlan(input({ slots, poolForDay: () => [backSquat, frontSquat, goblet], previous: { ...previous, quick: false } })).selections
    expect(slugs(reg)).toEqual(['back_squat', 'back_squat'])
  })

  // Ein kleiner, voller Plan: zwei Tage, A und B, schwer/normal/Plyo/Core/Accessory.
  const plyo = (slug: string, direction: string) =>
    ex({ slug, category_slug: 'jumps', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: direction })
  const fullPool = [
    kraft('back_squat', 'knee_dominant', { heavy_ok: true, load_class: 3 }),
    kraft('front_squat', 'knee_dominant', { heavy_ok: true, load_class: 3 }),
    kraft('goblet_squat', 'knee_dominant'),
    kraft('reverse_lunge', 'knee_dominant'),
    kraft('step_up', 'knee_dominant'),
    kraft('romanian_deadlift', 'hinge'),
    kraft('good_morning', 'hinge'),
    kraft('hip_thrust', 'hinge'),
    kraft('push_up', 'push'),
    kraft('dumbbell_bench_press', 'push'),
    kraft('landmine_press', 'push'),
    plyo('box_jump', 'vertical'), plyo('squat_jump', 'vertical'), plyo('tuck_jump', 'vertical'),
    plyo('broad_jump', 'horizontal'), plyo('bounding', 'horizontal'), plyo('hurdle_hop', 'horizontal'),
    ex({ slug: 'dead_bug', roles: ['core'], movement_type: 'sagittal' }),
    ex({ slug: 'hollow_hold', roles: ['core'], movement_type: 'sagittal' }),
    ex({ slug: 'ab_rollout', roles: ['core'], movement_type: 'sagittal' }),
    ex({ slug: 'nordic_curl', roles: ['accessory'], focus: 'hamstring' }),
    ex({ slug: 'slider_leg_curl', roles: ['accessory'], focus: 'hamstring' }),
    ex({ slug: 'swiss_ball_leg_curl', roles: ['accessory'], focus: 'hamstring' }),
  ]
  const fullSlots: Slot[] = (['A', 'B'] as WeekBlock[]).flatMap((wb) => [
    slot(wb, 1, 'lower_strength', 0, heavyKnee),
    slot(wb, 1, 'lower_strength', 1, normalHinge),
    slot(wb, 1, 'plyo', 0, { role: 'plyo', dimension: 'plyo_direction', plyoVariant: 'lower' }),
    slot(wb, 1, 'plyo', 1, { role: 'plyo', dimension: 'plyo_direction', plyoVariant: 'lower' }),
    slot(wb, 4, 'upper_strength', 0, { role: 'kraft', pattern: 'push', emphasis: 'normal', dimension: 'strength_plane' }),
    slot(wb, 4, 'lower_strength', 0, normalKnee),
    slot(wb, 4, 'core', 0, { role: 'core', dimension: 'core_plane' }),
    slot(wb, 4, 'accessory', 0, { role: 'accessory', dimension: 'accessory_focus' }),
  ])
  const fullQuota = new Map<string, string>()
  for (const s of fullSlots) {
    if (s.blockType === 'plyo') fullQuota.set(s.key, s.index === 0 ? 'vertical' : 'horizontal')
    if (s.blockType === 'core') fullQuota.set(s.key, 'sagittal')
    if (s.blockType === 'accessory') fullQuota.set(s.key, 'hamstring')
  }
  const fullInput = (over: Partial<SelectInput> = {}) =>
    input({ slots: fullSlots, poolForDay: () => fullPool, quotaBySlot: fullQuota, ...over })

  it('zwei schnelle Generierungen unterscheiden sich in jedem Slot mit ≥ 2 Kandidaten', () => {
    for (let p = 1; p <= 5; p++) {
      const first = selectPlan(fullInput({ planCount: p })).selections
      const second = selectPlan(fullInput({ planCount: p + 1, previous: previousFrom(first, true) })).selections
      const prev = byKey(first)
      let checked = 0
      for (const s of second) {
        expect(s.exercise).not.toBeNull()
        if (s.candidateCount < 2) continue
        checked++
        expect(s.exercise!.slug, s.slot.key).not.toBe(prev.get(s.slot.key)!.exercise!.slug)
      }
      expect(checked).toBe(fullSlots.length)
    }
  })

  it('bestimmt: gleiche Eingabe → gleiche Auswahl', () => {
    const a = selectPlan(fullInput({ planCount: 3 }))
    const b = selectPlan(fullInput({ planCount: 3 }))
    expect(b).toEqual(a)
    // Unabhängig von der Pool-Reihenfolge.
    const reversed = selectPlan(fullInput({ planCount: 3, poolForDay: () => [...fullPool].reverse() }))
    expect(slugs(reversed.selections)).toEqual(slugs(a.selections))
    // Ausgabe in der Reihenfolge der Eingabe-Slots, alle gefüllt.
    expect(a.selections.map((s) => s.slot.key)).toEqual(fullSlots.map((s) => s.key))
    expect(a.selections.every((s) => s.exercise !== null)).toBe(true)
  })
})

describe('selectPlan — Auffüllen (18.12.)', () => {
  const slot = (over: Partial<Slot>): Slot => ({ role: 'plyo', key: 'A:3:plyo:0', weekBlock: 'A', dayOfWeek: 3, blockType: 'plyo', index: 0, ...over })
  const run = (slots: Slot[], pool: ReturnType<typeof ex>[]) => selectPlan({
    slots, quotaBySlot: new Map(), fallbackOrder: () => [], poolForDay: () => pool,
    planeTargetBySlot: new Map(), userId: 'u', planCount: 0, previous: null,
  }).selections

  it('Mini-Plyo: Medizinball zuerst, Kabel/Landmine nur ohne Medizinball', () => {
    const mb = ex({ slug: 'rotational_med_ball_throw', roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_direction: 'rotational', medicine_ball: true })
    const cable = ex({ slug: 'explosive_rotational_cable_press', roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_direction: 'rotational', preferred: true })
    const mini = slot({ mini: 'rotation', plyoVariant: 'upper', extra: true })
    expect(run([mini], [cable, mb])[0].exercise!.slug).toBe('rotational_med_ball_throw')
    expect(run([mini], [cable])[0].exercise!.slug).toBe('explosive_rotational_cable_press')
  })

  it('Mini-Plyo nimmt dem Plyo-Block keine Übung weg, auch an einem früheren Tag (23.12.)', () => {
    const mb = ex({ slug: 'rotational_med_ball_throw', roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_direction: 'rotational', medicine_ball: true, preferred: true })
    const other = ex({ slug: 'plyo_push_up', roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_direction: 'vertical' })
    const block = slot({ key: 'A:3:plyo:0', dayOfWeek: 3, plyoVariant: 'upper' })
    const mini = slot({ key: 'A:1:plyo:0', dayOfWeek: 1, mini: 'rotation', plyoVariant: 'upper', extra: true })
    const slam = ex({ slug: 'half_kneeling_rotational_med_ball_slam', roles: ['plyo'], category_slug: 'upper_body_plyometrics', plyo_direction: 'rotational', medicine_ball: true })
    const pool = [mb, other, slam]
    const alone = run([block], pool)[0].exercise!.slug
    expect(alone).toBe('rotational_med_ball_throw')
    const withMini = byKey(run([mini, block], pool))
    expect(withMini.get('A:3:plyo:0')!.exercise!.slug).toBe(alone)
    // Mini-Plyo kommt nur dazu: es nimmt, was der Block übrig lässt.
    expect(withMini.get('A:1:plyo:0')!.exercise!.slug).toBe('half_kneeling_rotational_med_ball_slam')
  })
})
