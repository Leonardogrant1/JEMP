import { describe, it, expect } from 'vitest'
import { buildMobilitySession, buildConditioningSession, buildConditioningFinisherBlock, conditioningPoolSlugs } from '../build-simple-sessions'
import { ex, day } from './fixtures'

describe('buildMobilitySession', () => {
  const pool = ['hip_cars', 'shoulder_cars', 'ankle_cars', 'childs_pose', 'supine_twist']
    .map((slug) => ex({ slug, category_slug: 'mobility', measurement_type: 'duration' }))
  it('builds one mobility block with duration prescriptions', () => {
    const r = buildMobilitySession({ day: day({ session_type: 'mobility', minutes: 20 }), exercises: pool, orderIndex: 0 })!
    expect(r.session.session_type).toBe('mobility')
    const blockOut = r.session.blocks.find((b: any) => b.block_type === 'mobility')!
    expect(blockOut.exercises.length).toBeGreaterThanOrEqual(5)
    expect(blockOut.exercises.every((e: any) => e.target_duration_seconds > 0)).toBe(true)
  })
  it('returns null below 3 pool exercises', () => {
    expect(buildMobilitySession({ day: day(), exercises: pool.slice(0, 2), orderIndex: 0 })).toBeNull()
  })
})

describe('buildConditioningSession', () => {
  const pool = ['burpee', 'jumping_jacks', 'jump_rope_standard', 'bear_crawl']
    .map((slug) => ex({ slug, category_slug: 'lower_body_plyometrics', measurement_type: 'duration', intensity_score: 4 }))
  it('prescribes the interval format on every exercise', () => {
    const r = buildConditioningSession({ day: day({ session_type: 'conditioning', minutes: 30 }), exercises: pool, orderIndex: 0 })!
    const blockOut = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(blockOut.exercises.every((e: any) => e.target_rounds > 0 && e.target_duration_seconds > 0 && e.target_rest_seconds >= 0)).toBe(true)
  })
  it('picks the circuit format when enough intense exercises exist', () => {
    const intense = pool.map((p, i) => ({ ...p, intensity_score: 6, slug: p.slug + '_i' + i }))
    const r = buildConditioningSession({ day: day(), exercises: intense, orderIndex: 0 })!
    const blockOut = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(blockOut.exercises[0].target_duration_seconds).toBe(40) // circuit_40_20
  })
  it('familyOf (v3, 23.12.): höchstens eine Station je Familie, ohne Familien-Dopplung unverändert', () => {
    const taps = ['bulgarian_split_double_plate_taps', 'rapid_single_leg_side_plate_taps']
      .map((slug) => ex({ slug, category_slug: 'lower_body_plyometrics', measurement_type: 'duration', intensity_score: 3 }))
    const withTaps = [...pool, ...taps]
    const stations = (familyOf?: (e: any) => string) => buildConditioningSession({ day: day({ session_type: 'conditioning', minutes: 30 }), exercises: withTaps, orderIndex: 0, ...(familyOf ? { familyOf } : {}) })!
      .session.blocks.find((b: any) => b.block_type === 'conditioning')!.exercises.map((e: any) => e.exercise_slug)
    expect(stations()).toEqual(expect.arrayContaining(taps.map((t) => t.slug)))
    const deduped = stations((e) => (e.slug.includes('plate_taps') ? 'plate_taps' : e.slug))
    expect(deduped.filter((s: string) => s.includes('plate_taps'))).toHaveLength(1)
    expect(deduped).toHaveLength(stations().length)
    expect(stations((e) => e.slug)).toEqual(stations())
  })
  it('returns null and a note when the pool is empty', () => {
    const r = buildConditioningSession({ day: day(), exercises: [ex({ slug: 'bench_press', category_slug: 'strength' })], orderIndex: 0 })
    expect(r).toBeNull()
  })
})

describe('buildConditioningSession — Formate (Spec 2026-10-10)', () => {
  const circuitPool = ['burpee', 'jumping_jacks', 'jump_rope_standard', 'bear_crawl']
    .map((slug) => ex({ slug, category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 4 }))
  const runAnchor = ex({ slug: 'easy_jog', category_slug: 'sprints', measurement_type: 'duration', intensity_score: 2 })
  const machine = ex({ slug: 'rowing_erg', category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 5 })

  it('extensiv + runAnchor → Dauerlauf mit 35-min-Deckel (Review Focus 2/Spec §1.1)', () => {
    const r = buildConditioningSession({ day: day({ session_type: 'conditioning', minutes: 60 }), exercises: circuitPool, orderIndex: 0, format: 'extensive', runAnchor })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises).toHaveLength(1)
    expect(block.exercises[0].exercise_slug).toBe('easy_jog')
    expect(block.exercises[0].target_duration_seconds).toBe(35 * 60)
    expect(r.session.estimated_duration_minutes).toBe(43)
    expect(r.session.name).toBe('Conditioning — Basis')
    expect(r.session.description).toContain('bewusst kürzer')
  })
  it('extensiv ohne Deckel: 30-min-Tag → 22 min Lauf, keine Deckel-Erklärung', () => {
    const r = buildConditioningSession({ day: day({ session_type: 'conditioning', minutes: 30 }), exercises: circuitPool, orderIndex: 0, format: 'extensive', runAnchor })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises[0].target_duration_seconds).toBe(22 * 60)
    expect(r.session.description).not.toContain('bewusst kürzer')
  })
  it('extensiv ohne Outdoor → Maschine (3×7 min / 90 s), Pool-Präsenz = Verfügbarkeit (Review Focus 1)', () => {
    const r = buildConditioningSession({ day: day({ minutes: 45 }), exercises: [...circuitPool, machine], orderIndex: 0, format: 'extensive', runAnchor: null })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises).toHaveLength(1)
    expect(block.exercises[0].exercise_slug).toBe('rowing_erg')
    expect(block.exercises[0].target_duration_seconds).toBe(420)
    expect(block.exercises[0].target_rounds).toBe(3)
  })
  it('extensiv ohne Outdoor und Maschine → Zirkel 3×180 s, Rotation über planCount', () => {
    const r0 = buildConditioningSession({ day: day({ minutes: 45 }), exercises: circuitPool, orderIndex: 0, format: 'extensive', runAnchor: null, planCount: 0 })!
    const r1 = buildConditioningSession({ day: day({ minutes: 45 }), exercises: circuitPool, orderIndex: 0, format: 'extensive', runAnchor: null, planCount: 1 })!
    const slugs = (r: any) => r.session.blocks.find((b: any) => b.block_type === 'conditioning')!.exercises.map((e: any) => e.exercise_slug)
    expect(slugs(r0)).toHaveLength(3)
    expect(slugs(r0)[0]).not.toBe(slugs(r1)[0]) // Offset rotiert
    const first = r0.session.blocks.find((b: any) => b.block_type === 'conditioning')!.exercises[0]
    expect(first.target_duration_seconds).toBe(180)
    expect(first.target_rounds).toBe(2)
  })
  it('extensiv unfüllbar → degradiert auf intensiv mit Note', () => {
    const tiny = circuitPool.slice(0, 2).map((e) => ({ ...e, intensity_score: 7 })) // Zirkel braucht ≤5 und ≥3
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: [...tiny, ...circuitPool.slice(0, 1)], orderIndex: 0, format: 'extensive', runAnchor: null })!
    expect(r.notes.some((n) => n.includes('degradiert'))).toBe(true)
    expect(r.session.name).toBe('Conditioning — Intervalle')
  })
  it('default-Format bleibt intensiv (Back-Compat)', () => {
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: circuitPool, orderIndex: 0 })!
    expect(r.session.name).toBe('Conditioning — Intervalle')
  })
})

describe('buildConditioningSession — Rounds (Spec §1.3)', () => {
  const pool = ['burpee', 'jumping_jacks', 'bear_crawl']
    .map((slug) => ex({ slug, category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 4 }))
  const bag = ex({ slug: 'heavy_bag_work', category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 6 })
  const shadow = ex({ slug: 'shadow_boxing', category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 5 })

  it('Standard: EINE Übung à 180 s / 60 s Rundenpause; combat bevorzugt heavy_bag', () => {
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: [...pool, bag, shadow], orderIndex: 0, format: 'rounds', sportGroup: 'combat_sports' })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises[0].exercise_slug).toBe('heavy_bag_work')
    expect(block.exercises[0].target_duration_seconds).toBe(180)
    expect(block.exercises[0].target_rest_seconds).toBe(60)
    expect(r.session.name).toBe('Conditioning — Rounds')
  })
  it('Rundenzahl folgt day.minutes: 20-min-Tag → 3 Runden, 45-min-Tag → 5 (Review Focus 2)', () => {
    const rounds = (minutes: number) => {
      const r = buildConditioningSession({ day: day({ minutes }), exercises: [bag, ...pool], orderIndex: 0, format: 'rounds' })!
      const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
      return block.exercises.reduce((s: number, e: any) => s + e.target_rounds, 0)
    }
    expect(rounds(20)).toBe(3)
    expect(rounds(45)).toBe(5)
  })
  it('n ≥ 4 mit 2 Kandidaten → zwei alternierende Einträge mit geteilter Rundenzahl', () => {
    const r = buildConditioningSession({ day: day({ minutes: 45 }), exercises: [bag, shadow, ...pool], orderIndex: 0, format: 'rounds', sportGroup: 'combat_sports' })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises).toHaveLength(2)
    expect(block.exercises.map((e: any) => e.exercise_slug)).toEqual(['heavy_bag_work', 'shadow_boxing'])
    expect(block.exercises.reduce((s: number, e: any) => s + e.target_rounds, 0)).toBe(5)
  })
  it('Fallback-Dreiteilung ohne rundentaugliche Übung: 3×60 s, Pause an letzter Station', () => {
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: pool, orderIndex: 0, format: 'rounds' })!
    const block = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    expect(block.exercises).toHaveLength(3)
    expect(block.exercises.map((e: any) => e.target_rest_seconds)).toEqual([0, 0, 60])
    expect(block.exercises.every((e: any) => e.target_duration_seconds === 60)).toBe(true)
  })
})

describe('conditioningPoolSlugs — kein Maximal-Plyo im Intervall (QA 10.10.)', () => {
  const base = { category_slug: 'lower_body_plyometrics', measurement_type: 'duration' as const }
  const pool = [
    ex({ ...base, slug: 'bulgarian_split_squat_high_knee_jump', plyo_type: 'maximal', intensity_score: 8 }),
    ex({ ...base, slug: 'single_leg_reactive_box_jump', plyo_type: 'submaximal', intensity_score: 9 }),
    ex({ ...base, slug: 'pogos', plyo_type: 'submaximal', intensity_score: 5 }),
    ex({ slug: 'burpee', category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 6 }),
    ex({ slug: 'burpee_broad_jump', category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 8 }),
  ]
  it('schließt plyo_type maximal aus', () => {
    expect(conditioningPoolSlugs(pool)).not.toContain('bulgarian_split_squat_high_knee_jump')
  })
  it('schließt Intensität > 7 aus (auch submaximal/conditioning)', () => {
    const slugs = conditioningPoolSlugs(pool)
    expect(slugs).not.toContain('single_leg_reactive_box_jump')
    expect(slugs).not.toContain('burpee_broad_jump')
  })
  it('behält zyklische submaximale Plyos und Conditioning-Übungen', () => {
    expect(conditioningPoolSlugs(pool)).toEqual(expect.arrayContaining(['pogos', 'burpee']))
  })
  it('schließt Intensität < 3 aus — Leg Swings sind Prep, kein Conditioning (E2E 10.10.)', () => {
    const swings = ex({ slug: 'leg_swing_front_to_back', category_slug: 'lower_body_plyometrics', measurement_type: 'duration', intensity_score: 2 })
    expect(conditioningPoolSlugs([...pool, swings])).not.toContain('leg_swing_front_to_back')
  })
  it('buildConditioningSession nutzt denselben Filter', () => {
    const filler = ['jumping_jacks', 'bear_crawl', 'mountain_climber']
      .map((slug) => ex({ slug, category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 4 }))
    const r = buildConditioningSession({ day: day({ session_type: 'conditioning', minutes: 30 }), exercises: [...pool, ...filler], orderIndex: 0 })!
    const blockOut = r.session.blocks.find((b: any) => b.block_type === 'conditioning')!
    const chosen = blockOut.exercises.map((e: any) => e.exercise_slug)
    expect(chosen).not.toContain('bulgarian_split_squat_high_knee_jump')
    expect(chosen).not.toContain('single_leg_reactive_box_jump')
  })
})

describe('buildConditioningFinisherBlock — Format + Rotation (Spec §3.4)', () => {
  const pool = ['burpee', 'jump_rope_standard', 'bear_crawl', 'mountain_climber', 'jumping_jacks']
  it('Offset rotiert den Startpunkt — Monotonie-Regression', () => {
    const p0 = buildConditioningFinisherBlock(pool, 7, 'intensive', 0)!
    const p2 = buildConditioningFinisherBlock(pool, 7, 'intensive', 2)!
    expect(p0.exercises[0].exercise_slug).not.toBe(p2.exercises[0].exercise_slug)
    expect(p2.exercises).toHaveLength(3)
  })
  it('Pool-Länge 2 + Offset: keine Duplikate (Review Focus 5)', () => {
    const b = buildConditioningFinisherBlock(['burpee', 'bear_crawl'], 7, 'intensive', 1)!
    const slugs = b.exercises.map((e: any) => e.exercise_slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
  it('rounds-Finisher: eine Übung, 180/60, 2 Runden, bevorzugt heavy_bag_work', () => {
    const b = buildConditioningFinisherBlock([...pool, 'heavy_bag_work', 'shadow_boxing'], 7, 'rounds', 0)!
    expect(b.exercises).toHaveLength(1)
    expect(b.exercises[0].exercise_slug).toBe('heavy_bag_work')
    expect(b.exercises[0].target_duration_seconds).toBe(180)
    expect(b.exercises[0].target_rounds).toBe(2)
  })
  it('rounds ohne rundentaugliche Übung → intensive-Verhalten', () => {
    const b = buildConditioningFinisherBlock(['burpee', 'bear_crawl', 'mountain_climber'], 7, 'rounds', 0)!
    expect(b.exercises.length).toBeGreaterThanOrEqual(2)
    expect(b.exercises[0].target_duration_seconds).toBe(30)
  })
})

describe('buildConditioningFinisherBlock', () => {
  it('builds a compact interval block before the cooldown', () => {
    const block = buildConditioningFinisherBlock(['burpee', 'jump_rope_standard', 'bear_crawl'], 7)!
    expect(block.block_type).toBe('conditioning')
    expect(block.order_index).toBe(7)
    expect(block.exercises.length).toBeLessThanOrEqual(3)
    expect(block.exercises.every((e: any) => e.target_rounds > 0 && e.target_duration_seconds === 30)).toBe(true)
  })
  it('returns null below 2 slugs', () => {
    expect(buildConditioningFinisherBlock(['burpee'], 7)).toBeNull()
  })
})

describe('buildMobilitySession — Struktur-Umbau (QA 11.10.: sort().slice() wählte immer die 5 leichtesten)', () => {
  const mob = (slug: string, exercise_type: string, intensity: number, measurement = 'duration') =>
    ex({ slug, category_slug: 'mobility', exercise_type, intensity_score: intensity, measurement_type: measurement })
  const typedPool = [
    mob('box_breathing', 'breathing', 1), mob('diaphragmatic_breathing', 'breathing', 1),
    mob('ankle_cars', 'dynamic', 1), mob('hip_cars', 'dynamic', 2), mob('shoulder_cars', 'dynamic', 2),
    mob('jefferson_curl', 'dynamic', 5, 'reps'), mob('loaded_cossack_squat', 'dynamic', 5, 'reps'),
    mob('deep_squat_hold', 'dynamic', 3, 'duration'), mob('loaded_deep_lunge_rotation', 'dynamic', 5, 'reps'),
    mob('childs_pose', 'restorative', 1), mob('supine_twist', 'restorative', 1),
  ]

  it('baut Opener (Atmung, 90s) → Gelenke → aktiven Hauptteil (Int ≥3, 3 Sätze) → Abschluss (restorative)', () => {
    const r = buildMobilitySession({ day: day({ session_type: 'mobility', minutes: 20 }), exercises: typedPool, orderIndex: 0, planCount: 0 })!
    const exs = r.session.blocks[0].exercises as any[]
    const bySlug = (s: string) => typedPool.find((p) => p.slug === s)!
    expect(bySlug(exs[0].exercise_slug).exercise_type).toBe('breathing')
    expect(exs[0].target_duration_seconds).toBe(90)
    const actives = exs.filter((e) => (bySlug(e.exercise_slug).intensity_score ?? 0) >= 3)
    expect(actives.length).toBe(4) // volle Version (02.12.): 4 Hauptübungen à 3 Sätze
    for (const a of actives) expect(a.target_sets).toBe(3)
    expect(bySlug(exs[exs.length - 1].exercise_slug).exercise_type).toBe('restorative')
  })

  it('reps-gemessene aktive Übungen (Jefferson Curl) bekommen Wiederholungen, keine 45s', () => {
    const r = buildMobilitySession({ day: day({ session_type: 'mobility', minutes: 20 }), exercises: typedPool, orderIndex: 0, planCount: 3 })!
    const exs = r.session.blocks[0].exercises as any[]
    const repActives = exs.filter((e) => ['jefferson_curl', 'loaded_cossack_squat', 'loaded_deep_lunge_rotation'].includes(e.exercise_slug))
    expect(repActives.length).toBeGreaterThanOrEqual(1)
    for (const a of repActives) {
      expect(a.target_reps_max).toBeGreaterThan(0)
      expect(a.target_duration_seconds).toBeLessThanOrEqual(0)
    }
  })

  it('rotiert mit planCount — zwei Pläne sehen unterschiedliche Hauptteile', () => {
    const picks = (pc: number) => (buildMobilitySession({ day: day({ session_type: 'mobility', minutes: 20 }), exercises: typedPool, orderIndex: 0, planCount: pc })!
      .session.blocks[0].exercises as any[]).map((e) => e.exercise_slug).join(',')
    const distinct = new Set([picks(0), picks(1), picks(2)])
    expect(distinct.size).toBeGreaterThanOrEqual(2)
  })

  it('untypisierter Pool (kein exercise_type) → bisheriges Verhalten als Fallback', () => {
    const untyped = ['hip_cars', 'shoulder_cars', 'ankle_cars', 'childs_pose', 'supine_twist']
      .map((slug) => ex({ slug, category_slug: 'mobility', measurement_type: 'duration' }))
    const r = buildMobilitySession({ day: day({ session_type: 'mobility', minutes: 20 }), exercises: untyped, orderIndex: 0, planCount: 1 })!
    expect(r.session.blocks[0].exercises.length).toBeGreaterThanOrEqual(5)
  })
})

describe('buildMobilitySession — volle und kurze Version (02.12.)', () => {
  const mob = (slug: string, mobility_type: string, intensity: number, over: Partial<any> = {}) =>
    ex({ slug, category_slug: 'mobility', mobility_type, intensity_score: intensity, measurement_type: 'reps_or_duration', ...over })
  const pool = [
    mob('box_breathing', 'static', 1, { exercise_type: 'breathing', measurement_type: 'duration' }),
    mob('ankle_cars', 'dynamic', 1, { body_region: 'ankle' }),
    mob('hip_cars', 'dynamic', 2, { body_region: 'hip' }),
    mob('shoulder_cars', 'dynamic', 2, { body_region: 'shoulder' }),
    mob('wrist_mobility_circles', 'dynamic', 1, { body_region: 'forearm' }),
    mob('neck_circles', 'dynamic', 1, { body_region: 'neck' }),
    mob('cossack_squat', 'dynamic', 4, { body_region: 'groin' }),
    mob('deep_lunge_rotation', 'dynamic', 4, { body_region: 'hip' }),
    mob('jefferson_curl', 'loaded', 5, { body_region: 'thoracic' }),
    mob('loaded_cossack_squat', 'loaded', 5, { body_region: 'groin' }),
    mob('loaded_atg_split_squat', 'loaded', 5, { body_region: 'quad' }),
    mob('loaded_deep_squat_hold', 'loaded', 4, { body_region: 'hip', measurement_type: 'duration' }),
    mob('hip_90_90_stretch', 'static', 2, { body_region: 'hip', measurement_type: 'duration' }),
    mob('hip_flexor_lunge_stretch', 'static', 2, { body_region: 'hip', measurement_type: 'duration' }),
    mob('kneeling_adductor_stretch', 'static', 2, { body_region: 'groin', measurement_type: 'duration' }),
    mob('upper_trap_stretch', 'static', 1, { body_region: 'neck', measurement_type: 'duration' }),
    mob('overhead_triceps_stretch', 'static', 1, { body_region: 'tricep', measurement_type: 'duration' }),
    mob('glute_foam_roll', 'static', 2, { body_region: 'glute', measurement_type: 'duration' }),
    mob('quad_foam_roll', 'static', 2, { body_region: 'quad', measurement_type: 'duration' }),
  ]
  const typeOf = (slug: string) => pool.find((p) => p.slug === slug)!
  const run = (minutes: number, exercises = pool, planCount = 0) =>
    buildMobilitySession({ day: day({ session_type: 'mobility', minutes }), exercises, orderIndex: 0, planCount })!
      .session.blocks[0].exercises as any[]
  const parts = (exs: any[]) => ({
    opener: exs.filter((e) => typeOf(e.exercise_slug).exercise_type === 'breathing'),
    joints: exs.filter((e) => typeOf(e.exercise_slug).mobility_type === 'dynamic' && typeOf(e.exercise_slug).intensity_score <= 2),
    main: exs.filter((e) => typeOf(e.exercise_slug).mobility_type === 'loaded' || typeOf(e.exercise_slug).intensity_score >= 3),
    closers: exs.filter((e) => typeOf(e.exercise_slug).mobility_type === 'static' && typeOf(e.exercise_slug).exercise_type !== 'breathing'),
  })

  it('volle Version (30 min): 1 Atmung, 3 Gelenke, 4 Hauptübungen à 3 Sätze, 3 Dehnungen', () => {
    const p = parts(run(30))
    expect([p.opener.length, p.joints.length, p.main.length, p.closers.length]).toEqual([1, 3, 4, 3])
    for (const m of p.main) expect(m.target_sets).toBe(3)
  })

  it('Gelenk-Übung mit fester Einheit Wdh. bekommt 8–10 Wdh. statt Sekunden (17.12.)', () => {
    const repsPool = pool.map((p) => p.mobility_type === 'dynamic' && p.intensity_score <= 2 ? { ...p, measurement_type: 'reps' } : p)
    const joints = parts(run(30, repsPool)).joints
    expect(joints.length).toBeGreaterThan(0)
    for (const j of joints) {
      expect([j.target_reps_min, j.target_reps_max]).toEqual([8, 10])
      expect(j.target_duration_seconds).toBe(-1)
    }
  })

  it('Kurzversion (bis 15 min): 1 Atmung, 1 Gelenk, 2 Hauptübungen à 2 Sätze, 2 Dehnungen', () => {
    const p = parts(run(12))
    expect([p.opener.length, p.joints.length, p.main.length, p.closers.length]).toEqual([1, 1, 2, 2])
    for (const m of p.main) expect(m.target_sets).toBe(2)
  })

  it('Reihenfolge: Einstieg → Hauptteil → Dehnungen, Loaded nie am Anfang', () => {
    const exs = run(30)
    const role = (slug: string) => {
      const t = typeOf(slug)
      if (t.exercise_type === 'breathing') return 0
      if (t.mobility_type === 'dynamic' && t.intensity_score <= 2) return 1
      if (t.mobility_type === 'static') return 3
      return 2
    }
    const roles = exs.map((e) => role(e.exercise_slug))
    expect(roles).toEqual([...roles].sort((a, b) => a - b))
    expect(typeOf(exs[0].exercise_slug).mobility_type).not.toBe('loaded')
  })

  it('Hauptteil bevorzugt Loaded und steigt in der Intensität an', () => {
    const main = parts(run(30)).main.map((e) => e.exercise_slug)
    expect(main.every((s) => typeOf(s).mobility_type === 'loaded')).toBe(true)
    const intensities = main.map((s) => typeOf(s).intensity_score)
    expect(intensities).toEqual([...intensities].sort((a, b) => a - b))
  })

  describe('Verteilung Ober-/Unterkörper im Hauptteil', () => {
    // Viele Bein-Regionen, wenig Oberkörper — so sieht der echte Katalog aus.
    const legHeavy = [
      ...pool,
      mob('loaded_good_morning', 'loaded', 5, { body_region: 'hamstring' }),
      mob('loaded_deep_lunge_rotation', 'loaded', 5, { body_region: 'hip' }),
      mob('resisted_hip_cars', 'loaded', 5, { body_region: 'hip' }),
      mob('scap_push_up', 'dynamic', 3, { body_region: 'chest' }),
    ]
    const UPPER = new Set(['thoracic', 'shoulder', 'upper_back', 'chest'])
    const upperCount = (exs: any[], src: any[]) => exs
      .filter((e) => UPPER.has(src.find((p) => p.slug === e.exercise_slug)!.body_region))
      .filter((e) => { const t = src.find((p) => p.slug === e.exercise_slug)!; return t.mobility_type === 'loaded' || t.intensity_score >= 3 }).length
    const mainOf = (exs: any[], src: any[]) => exs.filter((e) => {
      const t = src.find((p) => p.slug === e.exercise_slug)!
      return t.mobility_type === 'loaded' || (t.mobility_type === 'dynamic' && t.intensity_score >= 3)
    })

    it('volle Version: zwei Oberkörper- und zwei Unterkörper-Übungen, in jedem Plan', () => {
      for (let planCount = 0; planCount < 8; planCount++) {
        const main = mainOf(run(30, legHeavy, planCount), legHeavy)
        expect(main).toHaveLength(4)
        expect(upperCount(main, legHeavy)).toBe(2)
      }
    })
    it('Kurzversion: eine Oberkörper- und eine Unterkörper-Übung', () => {
      for (let planCount = 0; planCount < 8; planCount++) {
        const main = mainOf(run(12, legHeavy, planCount), legHeavy)
        expect(main).toHaveLength(2)
        expect(upperCount(main, legHeavy)).toBe(1)
      }
    })
    it('ohne Loaded für den Oberkörper kommt eine aktive Oberkörper-Übung ohne Last', () => {
      const noUpperLoaded = legHeavy.filter((p) => p.slug !== 'jefferson_curl')
      const main = mainOf(run(30, noUpperLoaded), noUpperLoaded).map((e) => e.exercise_slug)
      expect(main).toContain('scap_push_up')
      expect(main[0]).toBe('scap_push_up') // niedrigste Intensität zuerst
    })
    it('gibt der Pool gar keine Oberkörper-Übung her, bleibt es bei vier Übungen', () => {
      const legsOnly = legHeavy.filter((p) => !UPPER.has(p.body_region) || p.intensity_score <= 2 || p.mobility_type === 'static')
      expect(mainOf(run(30, legsOnly), legsOnly)).toHaveLength(4)
    })
  })

  it('ohne Loaded im Pool füllen aktive dynamische Übungen den Hauptteil', () => {
    const noLoaded = pool.filter((p) => p.mobility_type !== 'loaded')
    const main = parts(run(12, noLoaded)).main.map((e) => e.exercise_slug)
    expect(main.sort()).toEqual(['cossack_squat', 'deep_lunge_rotation'])
  })

  it('Einstieg und Dehnungen passen zu den Bereichen des Hauptteils', () => {
    // Hauptteil hier nur Hüfte/Beine → kein Handgelenk- oder Nackenkreisen davor,
    // keine Trizeps- oder Nackendehnung danach.
    const hipOnly = pool.filter((p) => p.slug !== 'jefferson_curl')
    const p = parts(run(12, hipOnly))
    expect(['hip_cars', 'ankle_cars']).toContain(p.joints[0].exercise_slug)
    for (const c of p.closers) expect(['upper_trap_stretch', 'overhead_triceps_stretch']).not.toContain(c.exercise_slug)
  })

  it('am Schluss stehen Dehnungen — eine Foam Roll nur als Lückenfüller, höchstens eine', () => {
    const closers = parts(run(30)).closers.map((e) => e.exercise_slug)
    expect(closers.filter((s) => s.endsWith('_foam_roll'))).toHaveLength(0)
    const fewStretches = pool.filter((p) => p.mobility_type !== 'static' || p.exercise_type === 'breathing'
      || p.slug.endsWith('_foam_roll') || p.slug === 'hip_90_90_stretch')
    const thin = parts(run(30, fewStretches)).closers.map((e) => e.exercise_slug)
    expect(thin.filter((s) => s.endsWith('_foam_roll'))).toHaveLength(1)
    expect(thin).toContain('hip_90_90_stretch')
  })

  it('Loaded mit Gewichts-Equipment bekommt eine Last-Vorgabe (App fragt kg ab), Band und Rest bleiben bodyweight', () => {
    const withBand = [...pool.filter((p) => p.slug !== 'loaded_deep_squat_hold'), mob('resisted_hip_cars', 'loaded', 5, { body_region: 'hip' })]
    const weighted = new Set(['jefferson_curl', 'loaded_cossack_squat', 'loaded_atg_split_squat'])
    const exs = buildMobilitySession({
      day: day({ session_type: 'mobility', minutes: 30 }), exercises: withBand, orderIndex: 0, planCount: 0, weightedSlugs: weighted,
    })!.session.blocks[0].exercises as any[]
    const bySlug = Object.fromEntries(exs.map((e) => [e.exercise_slug, e]))
    for (const slug of weighted) {
      expect(bySlug[slug].target_load_type).toBe('rpe')
      expect(bySlug[slug].target_load_value).toBeGreaterThan(0)
    }
    expect(bySlug['resisted_hip_cars'].target_load_type).toBe('bodyweight')
    for (const e of exs.filter((x) => !weighted.has(x.exercise_slug))) expect(e.target_load_type).toBe('bodyweight')
  })

  it('ohne weightedSlugs (ältere Caller) bleibt alles bodyweight', () => {
    for (const e of run(30)) expect(e.target_load_type).toBe('bodyweight')
  })

  it('Höchstlevel: zu leichte Übungen dürfen in Einstieg und Dehnungen, nicht in den Hauptteil', () => {
    const easyJoint = mob('easy_ankle_circles', 'dynamic', 1, { body_region: 'hip' })
    const easyStretch = mob('easy_hip_stretch', 'static', 1, { body_region: 'hip', measurement_type: 'duration' })
    const easyLoaded = mob('easy_loaded_squat_hold', 'loaded', 3, { body_region: 'hip' })
    // Pool so klein, dass die Rahmen-Übungen gebraucht werden
    const small = pool.filter((p) => !['ankle_cars', 'hip_cars', 'shoulder_cars', 'wrist_mobility_circles', 'neck_circles',
      'hip_90_90_stretch', 'hip_flexor_lunge_stretch', 'kneeling_adductor_stretch', 'upper_trap_stretch', 'overhead_triceps_stretch'].includes(p.slug))
    const exs = (buildMobilitySession({
      day: day({ session_type: 'mobility', minutes: 30 }), exercises: small, orderIndex: 0, planCount: 0,
      frameExercises: [easyJoint, easyStretch, easyLoaded],
    })!.session.blocks[0].exercises as any[]).map((e) => e.exercise_slug)
    expect(exs).toContain('easy_ankle_circles')
    expect(exs).toContain('easy_hip_stretch')
    expect(exs).not.toContain('easy_loaded_squat_hold')
  })

  it('Hauptteil: Wiederholungen außer bei reinen Dauer-Übungen; Dehnungen 60 s', () => {
    const p = parts(run(30))
    for (const m of p.main) {
      if (typeOf(m.exercise_slug).measurement_type === 'duration') expect(m.target_duration_seconds).toBeGreaterThan(0)
      else expect(m.target_reps_max).toBeGreaterThan(0)
    }
    for (const c of p.closers) expect(c.target_duration_seconds).toBe(60)
  })

  it('Einstieg und Dehnungen decken Ober- UND Unterkörper ab, wenn der Hauptteil beides hat (03.12.)', () => {
    // Befund: Shoulder CARs, Spinal Rotation, Wall Slide vor Cossack Squat und Good Morning — keine Hüfte im Einstieg.
    const both = [
      mob('box_breathing', 'static', 1, { exercise_type: 'breathing', measurement_type: 'duration' }),
      mob('shoulder_cars', 'dynamic', 2, { body_region: 'shoulder' }),
      mob('wall_slide', 'dynamic', 2, { body_region: 'shoulder' }),
      mob('standing_spinal_rotation', 'dynamic', 2, { body_region: 'thoracic' }),
      mob('thoracic_rotation', 'dynamic', 2, { body_region: 'thoracic' }),
      mob('hip_cars', 'dynamic', 2, { body_region: 'hip' }),
      mob('dumbbell_pullover_stretch', 'loaded', 4, { body_region: 'shoulder' }),
      mob('overhead_squat_loaded', 'loaded', 5, { body_region: 'thoracic' }),
      mob('loaded_cossack_squat', 'loaded', 5, { body_region: 'groin' }),
      mob('loaded_good_morning', 'loaded', 5, { body_region: 'hamstring' }),
      mob('doorway_chest_stretch', 'static', 2, { body_region: 'chest', measurement_type: 'duration' }),
      mob('cobra_stretch', 'static', 2, { body_region: 'lower_back', measurement_type: 'duration' }),
      mob('childs_pose', 'static', 2, { body_region: 'lower_back', measurement_type: 'duration' }),
      mob('thread_the_needle', 'static', 2, { body_region: 'thoracic', measurement_type: 'duration' }),
      mob('hip_90_90_stretch', 'static', 2, { body_region: 'hip', measurement_type: 'duration' }),
    ]
    const LOWER = new Set(['hip', 'groin', 'hamstring', 'glute', 'quad', 'ankle', 'calf'])
    const region = (slug: string) => both.find((b) => b.slug === slug)!.body_region as string
    for (let planCount = 0; planCount < 8; planCount++) {
      const exs = run(30, both, planCount).map((e) => e.exercise_slug)
      const joints = exs.filter((s) => both.find((b) => b.slug === s)!.mobility_type === 'dynamic')
      const closers = exs.filter((s) => { const b = both.find((x) => x.slug === s)!; return b.mobility_type === 'static' && b.exercise_type !== 'breathing' })
      for (const group of [joints, closers]) {
        expect(group).toHaveLength(3)
        expect(group.some((s) => LOWER.has(region(s)))).toBe(true)
        expect(group.some((s) => !LOWER.has(region(s)))).toBe(true)
      }
    }
  })
})

describe('buildConditioningSession — order-Hook (Generator v3)', () => {
  const pool = ['burpee', 'jumping_jacks', 'jump_rope_standard', 'bear_crawl', 'high_knees']
    .map((slug) => ex({ slug, category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 4 }))
  const slugsOf = (r: any) => r.session.blocks.find((b: any) => b.block_type === 'conditioning').exercises.map((e: any) => e.exercise_slug)
  const reverse = (p: any[]) => [...p].sort((a, b) => b.slug.localeCompare(a.slug))

  it('ohne order unverändert (Intensität, dann Slug)', () => {
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: pool, orderIndex: 0 })!
    expect(slugsOf(r)).toEqual(['bear_crawl', 'burpee', 'high_knees', 'jump_rope_standard', 'jumping_jacks'])
  })
  it('order umgekehrt → andere Übungen/Reihenfolge', () => {
    const r = buildConditioningSession({ day: day({ minutes: 30 }), exercises: pool, orderIndex: 0, order: reverse })!
    expect(slugsOf(r)).toEqual(['jumping_jacks', 'jump_rope_standard', 'high_knees', 'burpee', 'bear_crawl'])
  })
  it('order wirkt auch auf die Rounds-Auswahl', () => {
    const rounds = ['heavy_bag_work', 'shadow_boxing', 'rowing_erg'].map((slug) => ex({ slug, category_slug: 'conditioning', measurement_type: 'duration', intensity_score: 4 }))
    const a = buildConditioningSession({ day: day({ minutes: 30 }), exercises: rounds, orderIndex: 0, format: 'rounds' })!
    const b = buildConditioningSession({ day: day({ minutes: 30 }), exercises: rounds, orderIndex: 0, format: 'rounds', order: reverse })!
    expect(slugsOf(a)[0]).toBe('heavy_bag_work')
    expect(slugsOf(b)[0]).toBe('shadow_boxing')
  })
})
