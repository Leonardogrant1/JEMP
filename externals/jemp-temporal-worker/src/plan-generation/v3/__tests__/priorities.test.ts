import { describe, it, expect } from 'vitest'
import { resolvePriorities, weightsFor, DIMENSION_KEYS } from '../priorities'
import type { PriorityRow } from '../types'

const FOOTBALL = 'sport-football'
const row = (athletic_group: string | null, sport_id: string | null, key: string, weight: number): PriorityRow => ({
  athletic_group, sport_id, dimension: 'accessory_focus', key, weight,
})

const rows: PriorityRow[] = [
  row('sprint_field', null, 'nacken', 0),
  row('sprint_field', null, 'wade', 2),
  row(null, FOOTBALL, 'nacken', 3),
  row('general', null, 'nacken', 2),
  row('general', null, 'griff', 3),
  row('general', null, 'wade', 3),
]

describe('resolvePriorities', () => {
  it('Sport-Eintrag schlägt Gruppe', () => {
    expect(resolvePriorities(rows, 'sprint_field', FOOTBALL)('accessory_focus', 'nacken')).toBe(3)
    expect(resolvePriorities(rows, 'sprint_field', null)('accessory_focus', 'nacken')).toBe(0)
  })
  it('Gruppe ohne Eintrag fällt auf general', () => {
    expect(resolvePriorities(rows, 'sprint_field', null)('accessory_focus', 'griff')).toBe(3)
  })
  it('general ohne Eintrag gibt 1', () => {
    expect(resolvePriorities(rows, 'sprint_field', null)('accessory_focus', 'huefte')).toBe(1)
  })
  it('athleticGroup null nutzt general', () => {
    expect(resolvePriorities(rows, null, null)('accessory_focus', 'nacken')).toBe(2)
  })
  it('Gewicht 0 bleibt 0 und fällt nicht auf general zurück', () => {
    expect(resolvePriorities(rows, 'sprint_field', null)('accessory_focus', 'nacken')).toBe(0)
  })
  it('Sport-Einträge anderer Sportarten werden ignoriert', () => {
    expect(resolvePriorities(rows, 'sprint_field', 'other')('accessory_focus', 'nacken')).toBe(0)
  })
})

describe('weightsFor / DIMENSION_KEYS', () => {
  it('liefert alle Schlüssel der Dimension', () => {
    const w = weightsFor(resolvePriorities(rows, 'sprint_field', null), 'accessory_focus')
    expect(Object.keys(w)).toEqual(DIMENSION_KEYS.accessory_focus)
    expect(w.nacken).toBe(0)
    expect(w.huefte).toBe(1)
  })
  it('strength_plane hat 12 Schlüssel', () => {
    expect(DIMENSION_KEYS.strength_plane).toHaveLength(12)
    expect(DIMENSION_KEYS.strength_plane).toContain('hinge:frontal')
  })
})
