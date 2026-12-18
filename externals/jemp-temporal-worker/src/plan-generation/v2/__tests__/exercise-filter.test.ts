import { describe, it, expect, vi } from 'vitest'
import { makeExerciseFilter, makeSportGate, type ExerciseFilterMaps } from '../prepare-v2'
import { usableEquipmentIds, warnMissingEnvironments } from '../exercise-filter'

const row = (id: string) => ({ id, min_level: 1, max_level: 100, categories: { id: 'cat1' } })

function maps(overrides: Partial<ExerciseFilterMaps> = {}): ExerciseFilterMaps {
  return {
    envByExercise: new Map([['sprint30', new Set(['env_outdoor'])], ['sled', new Set(['env_gym', 'env_outdoor'])], ['wall_drill', new Set(['env_gym'])]]),
    equipByExercise: new Map([['sled', new Set(['eq_sled'])]]),
    equipGroupsByExercise: new Map([['sled', [new Set(['eq_sled'])]]]),
    alwaysAvailableEquip: new Set(),
    userEnvs: new Set(['env_gym', 'env_outdoor']),
    userEquip: new Set(['eq_sled']),
    equipmentEnvs: new Map([['eq_sled', new Set(['env_gym'])]]),
    levelByCategoryId: new Map([['cat1', 50]]),
    hasLevelData: true,
    ...overrides,
  }
}

describe('makeExerciseFilter (per-day environments)', () => {
  it('global filter (no day env) keeps any-env match — bisheriges Verhalten', () => {
    const passes = makeExerciseFilter(maps(), null)
    expect(passes(row('sprint30'))).toBe(true) // outdoor ∈ userEnvs
    expect(passes(row('sled'))).toBe(true)
  })

  it('day env restricts exercises to that environment', () => {
    const gymDay = makeExerciseFilter(maps(), 'env_gym')
    expect(gymDay(row('sprint30'))).toBe(false) // outdoor-only am Gym-Tag
    const outdoorDay = makeExerciseFilter(maps(), 'env_outdoor')
    expect(outdoorDay(row('sprint30'))).toBe(true)
  })

  it('location-bound equipment only counts in its environment', () => {
    // Sled-Übung erlaubt gym+outdoor, aber das Sled-Equipment hängt im Gym.
    const outdoorDay = makeExerciseFilter(maps(), 'env_outdoor')
    expect(outdoorDay(row('sled'))).toBe(false)
    const gymDay = makeExerciseFilter(maps(), 'env_gym')
    expect(gymDay(row('sled'))).toBe(true)
  })

  it('equipment without location mapping is usable everywhere', () => {
    const m = maps({ equipmentEnvs: new Map() })
    expect(makeExerciseFilter(m, 'env_outdoor')(row('sled'))).toBe(true)
  })

  it('empty user equipment means bodyweight-only — equipment exercises are excluded', () => {
    // QA 15.10.: der frühere Skip bei leerem Equipment ließ Langhantel-Übungen
    // zu Null-Equipment-Usern durch. Leer heißt jetzt "nichts", nicht "unbekannt"
    // (der Onboarding-Bug, der leere Profile erzeugte, ist gefixt + Re-Prompt).
    const m = maps({ userEquip: new Set<string>() })
    expect(makeExerciseFilter(m, 'env_gym')(row('sled'))).toBe(false)
    expect(makeExerciseFilter(m, null)(row('sled'))).toBe(false)
    // Übungen ohne Equipment-Anforderung bleiben natürlich drin
    expect(makeExerciseFilter(m, 'env_outdoor')(row('sprint30'))).toBe(true)
  })
})

describe('makeExerciseFilter — Gerätegruppen (18.12.)', () => {
  const m = (userEquip: string[]) => maps({
    envByExercise: new Map([['back_squat', new Set(['env_gym'])]]),
    equipByExercise: new Map([['back_squat', new Set(['eq_barbell', 'eq_rack'])]]),
    equipGroupsByExercise: new Map([['back_squat', [new Set(['eq_barbell']), new Set(['eq_rack'])]]]),
    userEquip: new Set(userEquip), equipmentEnvs: new Map(),
  })
  it('Gerät „immer verfügbar“ (Erhöhung) zählt ohne Auswahl', () => {
    const elev = maps({
      envByExercise: new Map([['bss', new Set(['env_gym'])]]),
      equipByExercise: new Map([['bss', new Set(['eq_db', 'eq_bench', 'eq_elevation'])]]),
      equipGroupsByExercise: new Map([['bss', [new Set(['eq_db']), new Set(['eq_bench', 'eq_elevation'])]]]),
      userEquip: new Set(['eq_db']), equipmentEnvs: new Map(), alwaysAvailableEquip: new Set(['eq_elevation']),
    })
    expect(makeExerciseFilter(elev, null)(row('bss'))).toBe(true)
    expect(makeExerciseFilter({ ...elev, alwaysAvailableEquip: new Set() }, null)(row('bss'))).toBe(false)
  })
  it('Langhantel und Rack: beide nötig', () => {
    expect(makeExerciseFilter(m(['eq_rack']), null)(row('back_squat'))).toBe(false)
    expect(makeExerciseFilter(m(['eq_barbell', 'eq_rack']), null)(row('back_squat'))).toBe(true)
  })
})

describe('makeExerciseFilter — Übung ohne Ort-Zuordnung (18.12.)', () => {
  // Bis 18.12. galt eine Übung ohne Zeile in exercise_environments als überall
  // erlaubt; durch das 1000er-Limit fehlten auf Prod 15 Zuordnungen.
  it('ist nirgends erlaubt — weder an einem Ort-Tag noch ohne Tages-Ort', () => {
    expect(makeExerciseFilter(maps(), 'env_gym')(row('ohne_ort'))).toBe(false)
    expect(makeExerciseFilter(maps(), null)(row('ohne_ort'))).toBe(false)
    expect(makeExerciseFilter(maps({ userEnvs: new Set() }), null)(row('ohne_ort'))).toBe(false)
  })
  it('leere Ort-Menge zählt wie fehlende', () => {
    const m = maps({ envByExercise: new Map([['leer', new Set<string>()]]) })
    expect(makeExerciseFilter(m, null)(row('leer'))).toBe(false)
  })
})

describe('warnMissingEnvironments', () => {
  it('warnt einmal mit allen Übungen ohne Ort und gibt sie zurück', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const missing = warnMissingEnvironments(
      [{ id: 'sled', slug: 'sled_push' }, { id: 'a', slug: 'ohne_ort_a' }, { id: 'b', slug: 'ohne_ort_b' }],
      maps().envByExercise, 'v3',
    )
    expect(missing).toEqual(['ohne_ort_a', 'ohne_ort_b'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('[v3] 2 Übung(en) ohne Ort-Zuordnung')
    warn.mockRestore()
  })
  it('schweigt, wenn alle Übungen einen Ort haben', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(warnMissingEnvironments([{ id: 'sled', slug: 'sled_push' }], maps().envByExercise, 'v2')).toEqual([])
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('makeSportGate (QA 10.10. — v2-Portierung des is_sport_specific-Gates)', () => {

  const map = new Map([['ex-1', new Set(['combat_sports'])]])
  it('sport-spezifisch + passende Gruppe → sichtbar', () => {
    expect(makeSportGate(map, 'combat_sports')({ id: 'ex-1', is_sport_specific: true })).toBe(true)
  })
  it('sport-spezifisch + fremde Gruppe → unsichtbar (Shadow Boxing nicht für Fußballer)', () => {
    expect(makeSportGate(map, 'team_sports')({ id: 'ex-1', is_sport_specific: true })).toBe(false)
  })
  it('sport-spezifisch ohne Zuordnung → für niemanden sichtbar (Legacy-Parität)', () => {
    expect(makeSportGate(map, 'combat_sports')({ id: 'ex-2', is_sport_specific: true })).toBe(false)
  })
  it('nicht-spezifisch passiert immer — Zuordnung wirkt dann nur als Präferenz', () => {
    expect(makeSportGate(map, undefined)({ id: 'ex-1', is_sport_specific: false })).toBe(true)
  })
  it('feine Gruppe (18.12.): Shadow Boxing für Striking und Hybrid, nicht für Grappling', () => {
    const fine = new Map([['shadow', new Set(['combat_striking', 'combat_hybrid'])]])
    const row = { id: 'shadow', is_sport_specific: true }
    expect(makeSportGate(fine, 'combat_sports', 'combat_striking')(row)).toBe(true)
    expect(makeSportGate(fine, 'combat_sports', 'combat_hybrid')(row)).toBe(true)
    expect(makeSportGate(fine, 'combat_sports', 'combat_grappling')(row)).toBe(false)
    expect(makeSportGate(fine, 'combat_sports')(row)).toBe(false)
  })
})

describe('makeExerciseFilter — Höchstlevel im Rahmen ignorieren (02.12.)', () => {
  // User-Level 50; die Übung ist als Hauptübung ab Level 30 zu leicht.
  const tooEasy = { id: 'wall_drill', min_level: 1, max_level: 30, categories: { id: 'cat1' } }
  it('Standard: über dem Höchstlevel fällt die Übung raus', () => {
    expect(makeExerciseFilter(maps(), null)(tooEasy)).toBe(false)
  })
  it('ignoreMaxLevel: dieselbe Übung bleibt (Warm-up, Cooldown, Mobility-Einstieg)', () => {
    expect(makeExerciseFilter(maps(), null, { ignoreMaxLevel: true })(tooEasy)).toBe(true)
  })
  it('Mindestlevel, Equipment und Umgebung gelten auch mit ignoreMaxLevel', () => {
    const relaxed = makeExerciseFilter(maps({ userEquip: new Set() }), 'env_gym', { ignoreMaxLevel: true })
    expect(relaxed({ id: 'x', min_level: 60, max_level: 100, categories: { id: 'cat1' } })).toBe(false) // zu schwer
    expect(relaxed({ ...row('sled'), max_level: 30 })).toBe(false)     // Equipment fehlt
    expect(relaxed({ ...row('sprint30'), max_level: 30 })).toBe(false) // falsche Umgebung
  })
})

describe('usableEquipmentIds', () => {
  const m = () => maps({
    userEquip: new Set(['eq_sled', 'eq_db']),
    equipmentEnvs: new Map([['eq_sled', new Set(['env_gym'])], ['eq_db', new Set()]]),
  })

  it('ohne Tages-Umgebung: alles Equipment des Users', () => {
    expect(usableEquipmentIds(m(), null)).toEqual(new Set(['eq_sled', 'eq_db']))
  })

  it('ortsgebundenes Equipment nur in seiner Umgebung, ungebundenes überall', () => {
    expect(usableEquipmentIds(m(), 'env_gym')).toEqual(new Set(['eq_sled', 'eq_db']))
    expect(usableEquipmentIds(m(), 'env_outdoor')).toEqual(new Set(['eq_db']))
  })
})
