import { describe, it, expect } from 'vitest'
import { fillsSlot, withinRoleLevel, swapSlotSpec } from '../candidates'
import type { V3Exercise } from '../types'

function ex(over: Partial<V3Exercise>): V3Exercise {
  return {
    id: over.slug ?? 'x', slug: 'x', name: 'X', category_slug: 'strength',
    body_region: null, dominant_region: null, strength_pattern: null, plyo_type: null,
    plyo_slot: null, plyo_direction: null, isometric_type: null, dosing_override: null,
    core_type: null, sprint_type: null, covered_patterns: null, laterality: 'bilateral',
    min_level: 1, max_level: 100, intensity_score: 5, measurement_type: 'reps',
    legacy_block_slugs: null, movement_type: 'sagittal', is_explosive: false, regions: null,
    roles: [], heavy_ok: false, focus: null, role_max_level: null, load_class: 1, user_level: null,
    ...over,
  }
}

const backSquat = ex({ slug: 'back_squat', roles: ['kraft'], strength_pattern: 'knee_dominant', load_class: 3, intensity_score: 9 })
const boxJump = ex({
  slug: 'box_jump', category_slug: 'jumps', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: 'vertical',
})

describe('fillsSlot', () => {
  it('Monster Walk (nur aktivierung) füllt keinen Kraft-Slot', () => {
    const monsterWalk = ex({ slug: 'monster_walk', roles: ['aktivierung'], strength_pattern: 'knee_dominant' })
    expect(fillsSlot(monsterWalk, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal' })).toBe(false)
    expect(fillsSlot(monsterWalk, { role: 'aktivierung' })).toBe(true)
  })

  it('Kraft: Muster muss passen', () => {
    expect(fillsSlot(backSquat, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal' })).toBe(true)
    expect(fillsSlot(backSquat, { role: 'kraft', pattern: 'hinge', emphasis: 'normal' })).toBe(false)
  })

  it('Back Squat ohne heavy_ok füllt keinen schweren Slot', () => {
    expect(fillsSlot(backSquat, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' })).toBe(false)
    expect(fillsSlot({ ...backSquat, heavy_ok: true }, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' })).toBe(true)
  })

  it('light_only nie im schweren Slot', () => {
    const sq = { ...backSquat, heavy_ok: true, light_only: true }
    expect(fillsSlot(sq, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' })).toBe(false)
    expect(fillsSlot(sq, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal' })).toBe(true)
  })

  it('überwindende Isometrie nur bei emphasis light', () => {
    const imtp = ex({ slug: 'isometric_mid_thigh_pull', roles: ['kraft'], strength_pattern: 'hinge', isometric_type: 'overcoming', heavy_ok: true })
    expect(fillsSlot(imtp, { role: 'kraft', pattern: 'hinge', emphasis: 'light' })).toBe(true)
    expect(fillsSlot(imtp, { role: 'kraft', pattern: 'hinge', emphasis: 'normal' })).toBe(false)
    expect(fillsSlot(imtp, { role: 'kraft', pattern: 'hinge', emphasis: 'heavy' })).toBe(false)
  })

  it('Kraft filtert nie nach quotaKey', () => {
    expect(fillsSlot(backSquat, {
      role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal', dimension: 'strength_plane', quotaKey: 'frontal',
    })).toBe(true)
  })

  it('Plyo mit falscher Richtung → false', () => {
    expect(fillsSlot(boxJump, { role: 'plyo', dimension: 'plyo_direction', quotaKey: 'lateral', plyoVariant: 'lower' })).toBe(false)
    expect(fillsSlot(boxJump, { role: 'plyo', dimension: 'plyo_direction', quotaKey: 'vertical', plyoVariant: 'lower' })).toBe(true)
  })

  it('Plyo: Kategorie passend zur Variante', () => {
    const chestPass = ex({
      slug: 'med_ball_chest_pass', category_slug: 'upper_body_plyometrics', roles: ['plyo'],
      plyo_slot: 'explosive', plyo_direction: 'horizontal',
    })
    expect(fillsSlot(boxJump, { role: 'plyo', plyoVariant: 'upper' })).toBe(false)
    expect(fillsSlot(chestPass, { role: 'plyo', plyoVariant: 'upper' })).toBe(true)
    expect(fillsSlot(chestPass, { role: 'plyo', plyoVariant: 'lower' })).toBe(false)
    expect(fillsSlot(chestPass, { role: 'plyo', plyoVariant: null })).toBe(true)
    expect(fillsSlot(boxJump, { role: 'plyo' })).toBe(true)
  })

  it('Accessory/Core/Sprint: Schlüssel aus Fokus/Ebene/Sprint-Typ, ohne quotaKey egal', () => {
    const nordic = ex({ slug: 'nordic_curl', roles: ['accessory'], focus: 'hamstring' })
    expect(fillsSlot(nordic, { role: 'accessory', dimension: 'accessory_focus', quotaKey: 'hamstring' })).toBe(true)
    expect(fillsSlot(nordic, { role: 'accessory', dimension: 'accessory_focus', quotaKey: 'leiste' })).toBe(false)
    expect(fillsSlot(nordic, { role: 'accessory' })).toBe(true)

    const pallof = ex({ slug: 'pallof_press', roles: ['core'], core_type: 'anti_rotation', movement_type: 'transverse' })
    expect(fillsSlot(pallof, { role: 'core', dimension: 'core_plane', quotaKey: 'transverse' })).toBe(true)
    expect(fillsSlot(pallof, { role: 'core', dimension: 'core_plane', quotaKey: 'sagittal' })).toBe(false)

    const flying = ex({ slug: 'flying_sprint', category_slug: 'sprints', roles: ['sprint'], sprint_type: 'max_velocity' })
    expect(fillsSlot(flying, { role: 'sprint', dimension: 'sprint_type', quotaKey: 'max_velocity' })).toBe(true)
    expect(fillsSlot(flying, { role: 'sprint', dimension: 'sprint_type', quotaKey: 'acceleration' })).toBe(false)
  })
})

describe('withinRoleLevel', () => {
  const bwSquat = ex({ slug: 'bodyweight_squat', roles: ['kraft', 'aktivierung'], role_max_level: { kraft: 30 } })

  it('Bodyweight Squat {kraft:30}, Level 60 → kraft false, aktivierung true', () => {
    expect(withinRoleLevel(bwSquat, 'kraft', 60)).toBe(false)
    expect(withinRoleLevel(bwSquat, 'aktivierung', 60)).toBe(true)
    expect(withinRoleLevel(bwSquat, 'kraft', 30)).toBe(true)
  })

  it('Level null → true', () => {
    expect(withinRoleLevel(bwSquat, 'kraft', null)).toBe(true)
  })

  it('ohne role_max_level gilt max_level; min_level gilt immer', () => {
    const e = ex({ roles: ['kraft'], min_level: 20, max_level: 50 })
    expect(withinRoleLevel(e, 'kraft', 60)).toBe(false)
    expect(withinRoleLevel(e, 'kraft', 50)).toBe(true)
    expect(withinRoleLevel(e, 'kraft', 10)).toBe(false)
    expect(withinRoleLevel({ ...bwSquat, min_level: 40 }, 'aktivierung', 30)).toBe(false)
  })
})

describe('swapSlotSpec', () => {
  it('Kraft: Muster aus der Zuordnung, Gewichtung übernommen', () => {
    expect(swapSlotSpec('lower_strength', backSquat, 'knee_dominant', 'heavy'))
      .toEqual({ role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' })
  })

  it('Kraft ohne Zuordnung: Muster der Übung, normal', () => {
    expect(swapSlotSpec('lower_strength', backSquat, null, null))
      .toEqual({ role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal' })
  })

  it('Plyo: Richtung und Variante aus der aktuellen Übung', () => {
    expect(swapSlotSpec('plyo', boxJump, null, null))
      .toEqual({ role: 'plyo', dimension: 'plyo_direction', quotaKey: 'vertical', plyoVariant: 'lower' })
  })

  it('Accessory: Fokus, Core: Ebene', () => {
    const nordic = ex({ slug: 'nordic_curl', roles: ['accessory'], focus: 'hamstring' })
    expect(swapSlotSpec('accessory', nordic, null, null))
      .toEqual({ role: 'accessory', dimension: 'accessory_focus', quotaKey: 'hamstring' })
    const pallof = ex({ slug: 'pallof_press', roles: ['core'], core_type: 'anti_rotation', movement_type: 'transverse' })
    expect(swapSlotSpec('core', pallof, null, null))
      .toEqual({ role: 'core', dimension: 'core_plane', quotaKey: 'transverse' })
  })

  it('unbekannter Blocktyp → null', () => {
    expect(swapSlotSpec('warmup', backSquat, null, null)).toBeNull()
  })

  it('der Spec findet die aktuelle Übung wieder', () => {
    const spec = swapSlotSpec('plyo', boxJump, null, null)!
    expect(fillsSlot(boxJump, spec)).toBe(true)
  })
})
