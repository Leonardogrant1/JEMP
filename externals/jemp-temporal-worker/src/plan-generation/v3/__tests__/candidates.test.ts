import { describe, it, expect } from 'vitest'
import { fillsSlot, powerKind, sportStyleOk, withinRoleLevel, swapSlotSpec } from '../candidates'
import { ex } from './helpers'

const backSquat = ex({ slug: 'back_squat', roles: ['kraft'], strength_pattern: 'knee_dominant', load_class: 3, intensity_score: 9 })
const boxJump = ex({
  slug: 'box_jump', category_slug: 'jumps', roles: ['plyo'], plyo_slot: 'explosive', plyo_direction: 'vertical',
  power_type: 'plyometric',
})
const powerClean = ex({
  slug: 'power_clean', category_slug: 'strength', roles: ['kraft', 'plyo'], strength_pattern: 'hinge', heavy_ok: true,
  plyo_slot: 'explosive', plyo_direction: 'vertical', power_type: 'ballistic', load_class: 3,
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

  it('Kombi-Übung (is_combo) nur als leichte Ergänzung, nie im Hauptplatz', () => {
    const stepUpPress = ex({ slug: 'dumbbell_step_up_to_press', roles: ['kraft'], strength_pattern: 'knee_dominant', is_combo: true })
    expect(fillsSlot(stepUpPress, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'normal' })).toBe(false)
    expect(fillsSlot({ ...stepUpPress, heavy_ok: true }, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'heavy' })).toBe(false)
    expect(fillsSlot(stepUpPress, { role: 'kraft', pattern: 'knee_dominant', emphasis: 'light' })).toBe(true)
    expect(swapSlotSpec('lower_strength', stepUpPress, 'knee_dominant', 'normal')).toEqual({ role: 'kraft', pattern: 'knee_dominant', emphasis: 'light' })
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

  it('sportStyleOk: Überkreuzen nie für Kampfsport, Kampfstand nur für Kampfsport', () => {
    expect(sportStyleOk({ crosses_feet: true }, 'combat_striking')).toBe(false)
    expect(sportStyleOk({ crosses_feet: true }, 'sprint_field')).toBe(true)
    expect(sportStyleOk({ fight_stance: true }, 'combat_grappling')).toBe(true)
    expect(sportStyleOk({ fight_stance: true }, 'sprint_field')).toBe(false)
    expect(sportStyleOk({ fight_stance: true }, null)).toBe(false)
    expect(sportStyleOk({}, 'combat_hybrid')).toBe(true)
  })

  it('Fußarbeit (Kategorie cod) füllt einen Unterkörper-Slot quick_feet, keinen Oberkörper-Slot', () => {
    const ladder = { ...boxJump, slug: 'ickey', category_slug: 'cod', plyo_type: 'submaximal', plyo_slot: 'footwork' as const }
    expect(fillsSlot(ladder, { role: 'plyo', dimension: 'power_type', quotaKey: 'quick_feet', plyoVariant: 'lower' })).toBe(true)
    expect(fillsSlot(ladder, { role: 'plyo', dimension: 'power_type', quotaKey: 'quick_feet', plyoVariant: 'upper' })).toBe(false)
  })

  it('powerKind: ballistic = swing, plyometric submaximal = quick_feet, sonst max_jump', () => {
    expect(powerKind({ power_type: 'ballistic', plyo_type: null })).toBe('swing')
    expect(powerKind({ power_type: 'plyometric', plyo_type: 'submaximal' })).toBe('quick_feet')
    expect(powerKind({ power_type: 'plyometric', plyo_type: 'maximal' })).toBe('max_jump')
    // Landung/Stick ohne plyo_type zählt als Max-Sprung.
    expect(powerKind({ power_type: 'plyometric', plyo_type: null })).toBe('max_jump')
    expect(powerKind({ power_type: null, plyo_type: 'submaximal' })).toBeNull()
  })

  it('Plyo-Slot filtert nach Power-Art, die Richtung filtert nicht', () => {
    const spec = (quotaKey: string, softKey: string) =>
      ({ role: 'plyo' as const, dimension: 'power_type' as const, quotaKey, softDimension: 'plyo_direction' as const, softKey, plyoVariant: 'lower' as const })
    expect(fillsSlot(boxJump, spec('swing', 'vertical'))).toBe(false)
    expect(fillsSlot(boxJump, spec('max_jump', 'vertical'))).toBe(true)
    expect(fillsSlot(boxJump, spec('quick_feet', 'vertical'))).toBe(false)
    // Falsche Richtung: nur kein Bonus, weiterhin Kandidatin.
    expect(fillsSlot(boxJump, spec('max_jump', 'lateral'))).toBe(true)
    expect(fillsSlot(powerClean, spec('swing', 'horizontal'))).toBe(true)
    expect(fillsSlot(powerClean, spec('max_jump', 'vertical'))).toBe(false)
    const pogos = { ...boxJump, slug: 'pogos', plyo_type: 'submaximal', plyo_slot: 'reactive' as const }
    expect(fillsSlot(pogos, spec('quick_feet', 'vertical'))).toBe(true)
    expect(fillsSlot(pogos, spec('max_jump', 'vertical'))).toBe(false)
  })

  it('Power Clean (Kategorie strength) füllt einen Unterkörper-Plyo-Slot, keinen Oberkörper-Plyo-Slot', () => {
    expect(fillsSlot(powerClean, { role: 'plyo', dimension: 'power_type', quotaKey: 'swing', plyoVariant: 'lower' })).toBe(true)
    expect(fillsSlot(powerClean, { role: 'plyo', dimension: 'power_type', quotaKey: 'swing', plyoVariant: 'upper' })).toBe(false)
    expect(fillsSlot(powerClean, { role: 'plyo', plyoVariant: null })).toBe(true)
    // Ohne Rolle plyo bleibt eine Kraft-Übung draußen.
    expect(fillsSlot({ ...powerClean, roles: ['kraft'] }, { role: 'plyo', plyoVariant: 'lower' })).toBe(false)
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

  it('Plyo: Power-Typ fest, Richtung weich, Variante aus der aktuellen Übung', () => {
    expect(swapSlotSpec('plyo', boxJump, null, null)).toEqual({
      role: 'plyo', dimension: 'power_type', quotaKey: 'max_jump',
      softDimension: 'plyo_direction', softKey: 'vertical', plyoVariant: 'lower',
    })
    // Kategorie strength zählt als Säule unten.
    expect(swapSlotSpec('plyo', powerClean, null, null)).toMatchObject({ quotaKey: 'swing', plyoVariant: 'lower' })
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
