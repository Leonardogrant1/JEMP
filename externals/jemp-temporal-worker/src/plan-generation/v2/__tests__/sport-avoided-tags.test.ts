import { describe, it, expect } from 'vitest'
import { sportAvoidedConstraints } from '../sport-avoided-tags'
import { buildInjuryExclusions } from '../injury-constraints'

describe('Gemiedene Merkmale je Sportart (18.12.)', () => {
  const rows = [
    { athletic_group: 'racket_throw', sport_id: null, contraindication_tags: { slug: 'shoulder_anterior_loaded' } },
    { athletic_group: null, sport_id: 'volleyball', contraindication_tags: { slug: 'shoulder_anterior_loaded' } },
    { athletic_group: 'jump_court', sport_id: null, contraindication_tags: { slug: 'other_tag' } },
  ]
  it('Sportgruppe oder Sportart, als Sperre (block), nie akut', () => {
    expect(sportAvoidedConstraints(rows, 'racket_throw', 'tennis')).toEqual([{ tag_slug: 'shoulder_anterior_loaded', mode: 'block', acute: false }])
    expect(sportAvoidedConstraints(rows, 'jump_court', 'volleyball').map((c) => c.tag_slug).sort()).toEqual(['other_tag', 'shoulder_anterior_loaded'])
    expect(sportAvoidedConstraints(rows, 'sprint_field', 'soccer')).toEqual([])
  })
  it('sperrt die markierten Übungen über denselben Weg wie Verletzungen', () => {
    const tags = new Map([['weighted_dip', new Set(['shoulder_anterior_loaded'])], ['bench', new Set<string>()]])
    const ex = buildInjuryExclusions(sportAvoidedConstraints(rows, 'racket_throw', 'tennis'), tags)
    expect([...ex.blockedIds]).toEqual(['weighted_dip'])
    expect(ex.acute).toBe(false)
  })
})
