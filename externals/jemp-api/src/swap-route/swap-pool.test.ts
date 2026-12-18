import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSwapPool } from './swap-pool'
import type { V2Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v2/pool'
import type { ExerciseFilterMaps } from '../../../jemp-temporal-worker/src/plan-generation/v2/exercise-filter'
import { swapSlotSpec } from '../../../jemp-temporal-worker/src/plan-generation/v3/candidates'
import type { V3Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v3/types'

let n = 0
function mkEx(over: Partial<V2Exercise>): V2Exercise {
  n += 1
  return {
    id: `id_${n}`, slug: `ex_${n}`, name: `Ex ${n}`, category_slug: 'strength',
    body_region: 'chest', dominant_region: null, strength_pattern: 'push_horizontal',
    plyo_type: null, core_type: null, sprint_type: null, covered_patterns: null,
    laterality: 'bilateral', min_level: 1, max_level: 100, intensity_score: 6,
    measurement_type: 'reps', exercise_type: null, legacy_block_slugs: null,
    movement_type: 'sagittal', is_explosive: false, regions: null,
    is_sport_specific: false, preferred: false, ...over,
  }
}
// Seit 18.12. ist eine Übung ohne Ort-Zuordnung nirgends erlaubt: in den Tests
// hat jede Übung standardmäßig einen Ort (Gym), sofern sie nicht eigens gesetzt ist.
class EnvWithDefault extends Map<string, Set<string>> {
  get(id: string): Set<string> | undefined { return super.has(id) ? super.get(id) : new Set(['env_gym']) }
}
function mkMaps(over: Partial<ExerciseFilterMaps> = {}): ExerciseFilterMaps {
  return {
    envByExercise: new EnvWithDefault(), equipByExercise: new Map(), equipGroupsByExercise: new Map(), alwaysAvailableEquip: new Set(),
    userEnvs: new Set(), userEquip: new Set(), equipmentEnvs: new Map(),
    levelByCategoryId: new Map([['cat_strength', 50]]), hasLevelData: true, ...over,
  }
}
const gate = () => true
// Hinweis: makeExerciseFilter prüft Level über row.categories.id — der Handler
// (Task 6) hängt categories an die V2Exercise-Rows an; die Tests tun dasselbe:
function withCat(e: V2Exercise): V2Exercise & { categories: { id: string } } {
  return { ...e, categories: { id: 'cat_strength' } }
}

test('Pattern-Bindung: Pull-Zeile liefert keine Push-Kandidaten (Coverage-Garantie)', () => {
  const pull = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const push = withCat(mkEx({ slug: 'bench_press', strength_pattern: 'push_horizontal' }))
  const pull2 = withCat(mkEx({ slug: 'cable_row', strength_pattern: 'pull_horizontal' }))
  const r = buildSwapPool({
    exercises: [pull, push, pull2], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: pull,
    assignedPattern: 'pull_horizontal', patternEmphasis: 'normal',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['cable_row'])
})
test('Pattern-Ableitung bei Alt-Plan (assignedPattern null): strength_pattern der Übung zählt', () => {
  const pull = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const push = withCat(mkEx({ slug: 'bench_press', strength_pattern: 'push_horizontal' }))
  const pull2 = withCat(mkEx({ slug: 'cable_row', strength_pattern: 'pull_horizontal' }))
  const r = buildSwapPool({
    exercises: [pull, push, pull2], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: pull,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['cable_row'])
})
test('Heavy-Filter über pattern_emphasis: frontal/Activation fliegt raus', () => {
  const cur = withCat(mkEx({ slug: 'back_squat', strength_pattern: 'knee_dominant', intensity_score: 8 }))
  const strong = withCat(mkEx({ slug: 'front_squat', strength_pattern: 'knee_dominant', intensity_score: 7 }))
  const weak = withCat(mkEx({ slug: 'lateral_lunge', strength_pattern: 'knee_dominant', movement_type: 'frontal', intensity_score: 4 }))
  const r = buildSwapPool({
    exercises: [cur, strong, weak], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'heavy',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['front_squat'])
})
test('Accessory ohne Pattern: Region-Bindung statt voller Block-Pool (QA 19.10.)', () => {
  const cur = withCat(mkEx({ slug: 'calf_raise', strength_pattern: null, body_region: 'calf' }))
  const sameRegion = withCat(mkEx({ slug: 'seated_calf_raise', strength_pattern: null, body_region: 'calf' }))
  const otherRegion = withCat(mkEx({ slug: 'tib_raise', strength_pattern: null, body_region: 'ankle' }))
  const r = buildSwapPool({
    exercises: [cur, sameRegion, otherRegion], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'accessory', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  // ankle liegt zwar im Accessory-Block-Pool, trifft aber nicht die Region
  // der getauschten Übung — Waden tauschen nur gegen Waden.
  assert.deepEqual(r.alternatives.map(a => a.slug), ['seated_calf_raise'])
})
test('Fail-closed: Kraftblock-Zeile ohne auflösbares Pattern liefert KEINE Alternativen statt alle (Review 20.10.)', () => {
  // strength_pattern null + Kategorie != strength → matcht kein Pattern:
  // ohne Fail-closed wäre die Pattern-Bindung komplett deaktiviert.
  const cur = withCat(mkEx({ slug: 'mystery_move', strength_pattern: null, category_slug: 'mobility', body_region: 'quad' }))
  const alt = withCat(mkEx({ slug: 'bench_press', strength_pattern: 'push_horizontal' }))
  const r = buildSwapPool({
    exercises: [cur, alt], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.equal(r.alternatives.length, 0)
  assert.equal(r.locked.length, 0)
})
test('Region-Joker: full_body-Drills passen zu jeder Region, Fremd-Region bleibt draußen', () => {
  const cur = withCat(mkEx({ slug: 'cossack_squat', strength_pattern: null, category_slug: 'mobility', body_region: 'groin', legacy_block_slugs: ['warmup'] }))
  // dominant_region gesetzt: effectiveRegion wäre 'hip' — der Joker muss
  // trotzdem über das rohe body_region='full_body' greifen.
  const fullBody = withCat(mkEx({ slug: 'worlds_greatest_stretch', strength_pattern: null, category_slug: 'mobility', body_region: 'full_body', dominant_region: 'hip', legacy_block_slugs: ['warmup'] }))
  const foreign = withCat(mkEx({ slug: 'arm_circle', strength_pattern: null, category_slug: 'mobility', body_region: 'shoulder', legacy_block_slugs: ['warmup'] }))
  const r = buildSwapPool({
    exercises: [cur, fullBody, foreign], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'warmup', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['worlds_greatest_stretch'])
})
test('Warmup-Familie: CNS-Drill tauscht nur gegen CNS-Drill, Mobility bleibt draußen', () => {
  // sprints-Kategorie ohne sprint_type + Int <= 4 = CNS-Mikro-Dosis-Drill
  const cur = withCat(mkEx({ slug: 'a_skip_drill', strength_pattern: null, category_slug: 'sprints', sprint_type: null, intensity_score: 4, body_region: 'full_body' }))
  // Bestandsplan-A-Skip: tauscht gegen stationäre CNS-Drills, nicht gegen
  // andere Bahn-Drills (27.11.: Lauf-ABC gehört in die Speed-Session).
  // High Knees gehen auf der Stelle und zählen seit 02.12. als stationär.
  const cns = withCat(mkEx({ slug: 'wall_drill_march', strength_pattern: null, category_slug: 'sprints', sprint_type: null, intensity_score: 3, body_region: 'full_body' }))
  const inPlace = withCat(mkEx({ slug: 'high_knees', strength_pattern: null, category_slug: 'sprints', sprint_type: null, intensity_score: 4, body_region: 'full_body' }))
  const lane = withCat(mkEx({ slug: 'b_skip_drill', strength_pattern: null, category_slug: 'sprints', sprint_type: null, intensity_score: 4, body_region: 'full_body' }))
  const mob = withCat(mkEx({ slug: 'ankle_cars', strength_pattern: null, category_slug: 'mobility', body_region: 'ankle', legacy_block_slugs: ['warmup'] }))
  const r = buildSwapPool({
    exercises: [cur, cns, inPlace, lane, mob], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'warmup', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['high_knees', 'wall_drill_march'])
})
test('Warmup-Familie: Mobility-Drill bekommt keine CNS-Drills angeboten', () => {
  const cur = withCat(mkEx({ slug: 'shoulder_cars', strength_pattern: null, category_slug: 'mobility', body_region: 'shoulder', legacy_block_slugs: ['warmup'] }))
  const cns = withCat(mkEx({ slug: 'carioca', strength_pattern: null, category_slug: 'sprints', sprint_type: null, intensity_score: 4, body_region: 'full_body' }))
  const mob = withCat(mkEx({ slug: 'arm_circle', strength_pattern: null, category_slug: 'mobility', body_region: 'shoulder', legacy_block_slugs: ['warmup'] }))
  const r = buildSwapPool({
    exercises: [cur, cns, mob], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'warmup', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['arm_circle'])
})
test('Session-Dedupe: bereits verplante Übungen sind keine Alternativen (QA 19.10.)', () => {
  const cur = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const inSession = withCat(mkEx({ slug: 'cable_row', strength_pattern: 'pull_horizontal' }))
  const fresh = withCat(mkEx({ slug: 'db_row', strength_pattern: 'pull_horizontal' }))
  const r = buildSwapPool({
    exercises: [cur, inSession, fresh], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: cur,
    assignedPattern: 'pull_horizontal', patternEmphasis: 'normal',
    excludeExerciseIds: new Set([inSession.id]),
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['db_row'])
})
test('Warmup: Mobility tauscht nur innerhalb derselben Region (QA 19.10.)', () => {
  const cur = withCat(mkEx({ slug: 'ankle_cars', strength_pattern: null, category_slug: 'mobility', body_region: 'ankle', legacy_block_slugs: ['warmup'] }))
  const sameRegion = withCat(mkEx({ slug: 'ankle_rocks', strength_pattern: null, category_slug: 'mobility', body_region: 'ankle', legacy_block_slugs: ['warmup'] }))
  const otherRegion = withCat(mkEx({ slug: 'thoracic_rotation', strength_pattern: null, category_slug: 'mobility', body_region: 'thoracic', legacy_block_slugs: ['warmup'] }))
  const r = buildSwapPool({
    exercises: [cur, sameRegion, otherRegion], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'warmup', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['ankle_rocks'])
})
test('Level-Lock: zu schwere Übung landet in locked mit unlock_level (nie in alternatives)', () => {
  const cur = withCat(mkEx({ slug: 'squat', strength_pattern: 'knee_dominant' }))
  const hard = withCat(mkEx({ slug: 'pistol_squat', strength_pattern: 'knee_dominant', min_level: 70 }))
  const easy = withCat(mkEx({ slug: 'goblet_squat', strength_pattern: 'knee_dominant' }))
  const r = buildSwapPool({
    exercises: [cur, hard, easy], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['goblet_squat'])
  assert.deepEqual(r.locked, [{ exercise: hard, unlock_level: 70 }])
})
test('Ohne Level-Daten: alles in alternatives, locked leer (Review Focus 5)', () => {
  const cur = withCat(mkEx({ slug: 'squat', strength_pattern: 'knee_dominant' }))
  const hard = withCat(mkEx({ slug: 'pistol_squat', strength_pattern: 'knee_dominant', min_level: 70 }))
  const r = buildSwapPool({
    exercises: [cur, hard], maps: mkMaps({ hasLevelData: false, levelByCategoryId: new Map() }),
    sportGate: gate, dayEnvId: null, blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['pistol_squat'])
  assert.equal(r.locked.length, 0)
})
test('dayEnvId null crasht nicht und nutzt Any-Env (Review Focus 4)', () => {
  const cur = withCat(mkEx({ slug: 'squat', strength_pattern: 'knee_dominant' }))
  const alt = withCat(mkEx({ slug: 'front_squat', strength_pattern: 'knee_dominant' }))
  const r = buildSwapPool({
    exercises: [cur, alt], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
  })
  assert.equal(r.alternatives.length, 1)
})
test('Equipment-Fail und Sport-Gate halten Kandidaten draußen (Spec §6)', () => {
  const cur = withCat(mkEx({ slug: 'squat', strength_pattern: 'knee_dominant' }))
  const barbell = withCat(mkEx({ slug: 'back_squat', strength_pattern: 'knee_dominant' }))
  const sporty = withCat(mkEx({ slug: 'keeper_squat', strength_pattern: 'knee_dominant', is_sport_specific: true }))
  const maps = mkMaps({ equipByExercise: new Map([[barbell.id, new Set(['equip_barbell'])]]), equipGroupsByExercise: new Map([[barbell.id, [new Set(['equip_barbell'])]]]) })
  const r = buildSwapPool({
    exercises: [cur, barbell, sporty], maps, sportGate: (row) => !row.is_sport_specific,
    dayEnvId: null, blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
  })
  // barbell: User besitzt kein Equipment → raus; sporty: Gate → raus (auch nicht in locked)
  assert.equal(r.alternatives.length, 0)
  assert.equal(r.locked.length, 0)
})
test('Ungetaggte Alt-Plan-Zeile (coarse push): getaggte Push-Kandidaten bleiben im Pool', () => {
  const cur = withCat(mkEx({ slug: 'old_press', strength_pattern: null, body_region: 'chest' }))
  const tagged = withCat(mkEx({ slug: 'bench_press', strength_pattern: 'push_horizontal' }))
  const pullEx = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const r = buildSwapPool({
    exercises: [cur, tagged, pullEx], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['bench_press'])
})
test('Ebenen-Sortierung: gleiche movement_type wie aktuelle Übung zuerst', () => {
  const cur = withCat(mkEx({ slug: 'rot_press', strength_pattern: 'push_horizontal', movement_type: 'transverse' }))
  const sag = withCat(mkEx({ slug: 'a_bench', strength_pattern: 'push_horizontal', movement_type: 'sagittal' }))
  const rot = withCat(mkEx({ slug: 'z_landmine', strength_pattern: 'push_horizontal', movement_type: 'transverse' }))
  const r = buildSwapPool({
    exercises: [cur, sag, rot], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'upper_strength', currentExercise: cur,
    assignedPattern: 'push_horizontal', patternEmphasis: 'normal',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['z_landmine', 'a_bench'])
})
test('Legacy-Blocktyp "pull": getaggte pull_horizontal-Zeile liefert nur Pull-Kandidaten (Finding 2a)', () => {
  const pull = withCat(mkEx({ slug: 'cable_row', strength_pattern: 'pull_horizontal' }))
  const pull2 = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const push = withCat(mkEx({ slug: 'bench_press', strength_pattern: 'push_horizontal' }))
  const r = buildSwapPool({
    exercises: [pull, pull2, push], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'pull', currentExercise: pull,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['barbell_row'])
})
test('Legacy-Blocktyp "lower_body": knee_dominant-Zeile liefert keine Hinge-Kandidaten (Finding 2a)', () => {
  const squat = withCat(mkEx({ slug: 'goblet_squat', strength_pattern: 'knee_dominant' }))
  const frontSquat = withCat(mkEx({ slug: 'front_squat', strength_pattern: 'knee_dominant' }))
  const deadlift = withCat(mkEx({ slug: 'rdl', strength_pattern: 'hinge' }))
  const r = buildSwapPool({
    exercises: [squat, frontSquat, deadlift], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_body', currentExercise: squat,
    assignedPattern: null, patternEmphasis: null,
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['front_squat'])
})
test('Verletzungs-Constraint: blockierte Übung verschwindet, taucht NICHT als locked auf (Task 7, Review Focus 5)', () => {
  const cur = withCat(mkEx({ slug: 'squat', strength_pattern: 'knee_dominant' }))
  // Gleiche Fixtur wie der 'Level-Lock'-Test: min_level 70 würde ohne
  // injuryExclusions in locked landen (siehe oben) — hier blockiert, also raus.
  const blockedHard = withCat(mkEx({ slug: 'pistol_squat', strength_pattern: 'knee_dominant', min_level: 70 }))
  const easy = withCat(mkEx({ slug: 'goblet_squat', strength_pattern: 'knee_dominant' }))
  const r = buildSwapPool({
    exercises: [cur, blockedHard, easy], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
    injuryExclusions: { blockedIds: new Set([blockedHard.id]), lightOnlyIds: new Set(), acute: false },
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['goblet_squat'])
  assert.equal(r.locked.length, 0)
})
test('Verletzungs-Constraint: light_only scheidet am Heavy-Slot aus, bleibt bei normal sichtbar (Task 7)', () => {
  const cur = withCat(mkEx({ slug: 'back_squat', strength_pattern: 'knee_dominant', intensity_score: 8 }))
  // sagittal + intensity_score 7 würde den bestehenden Heavy-Filter (Zeile 126)
  // ohne den Constraint-Check locker bestehen — der light_only-Gate muss ihn
  // zusätzlich am Heavy-Slot ausschließen.
  const lightOnly = withCat(mkEx({ slug: 'front_squat', strength_pattern: 'knee_dominant', intensity_score: 7 }))
  const exclusions = { blockedIds: new Set<string>(), lightOnlyIds: new Set([lightOnly.id]), acute: false }
  const heavyResult = buildSwapPool({
    exercises: [cur, lightOnly], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'heavy',
    injuryExclusions: exclusions,
  })
  assert.equal(heavyResult.alternatives.length, 0)
  const normalResult = buildSwapPool({
    exercises: [cur, lightOnly], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'lower_strength', currentExercise: cur,
    assignedPattern: 'knee_dominant', patternEmphasis: 'normal',
    injuryExclusions: exclusions,
  })
  assert.deepEqual(normalResult.alternatives.map(a => a.slug), ['front_squat'])
})
test('Finding 2: light_only scheidet auch am heavy Plyo-Lead-Block aus (kein Pattern-Kontext)', () => {
  // Plyo hat kein strength_pattern → patterns.length ist immer 0 → das
  // bestehende `heavy`-Flag (Pattern-Kontext) bleibt false, egal was
  // patternEmphasis ist. Ohne blockEmphasis würde light_only hier nie am
  // heavy-Slot ausscheiden (genau die Lücke aus dem Review).
  const cur = withCat(mkEx({ slug: 'box_jump', strength_pattern: null, category_slug: 'jumps', intensity_score: 8 }))
  const lightOnly = withCat(mkEx({ slug: 'depth_jump', strength_pattern: null, category_slug: 'jumps', intensity_score: 8 }))
  const exclusions = { blockedIds: new Set<string>(), lightOnlyIds: new Set([lightOnly.id]), acute: false }
  const heavyResult = buildSwapPool({
    exercises: [cur, lightOnly], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'plyo', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null, blockEmphasis: 'heavy',
    injuryExclusions: exclusions,
  })
  assert.equal(heavyResult.alternatives.length, 0)
  const lightResult = buildSwapPool({
    exercises: [cur, lightOnly], maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug: 'plyo', currentExercise: cur,
    assignedPattern: null, patternEmphasis: null, blockEmphasis: 'light',
    injuryExclusions: exclusions,
  })
  assert.deepEqual(lightResult.alternatives.map(a => a.slug), ['depth_jump'])
})

// ── v3-Pläne (Task 18): fillsSlot statt Muster-/Region-/Tag-Prüfung ─────────
function mkV3(over: Partial<V3Exercise>): V3Exercise & { categories: { id: string } } {
  return {
    ...withCat(mkEx({})), roles: ['kraft'], heavy_ok: false, focus: null, role_max_level: null,
    load_class: 1, user_level: 50, power_type: null, ...over,
  }
}
function v3Input(all: V3Exercise[], current: V3Exercise, blockTypeSlug: string,
  assignedPattern: string | null = null, patternEmphasis: 'heavy' | 'normal' | null = null) {
  const spec = swapSlotSpec(blockTypeSlug, current, assignedPattern, patternEmphasis)
  assert.ok(spec)
  return {
    exercises: all, maps: mkMaps(), sportGate: gate, dayEnvId: null,
    blockTypeSlug, currentExercise: current, assignedPattern, patternEmphasis,
    v3: { spec, byId: new Map(all.map((e) => [e.id, e])) },
  }
}

test('v3: Accessory mit Fokus leiste → nur leiste-Alternativen', () => {
  const cur = mkV3({ slug: 'copenhagen', roles: ['accessory'], focus: 'leiste', body_region: 'hip', strength_pattern: null })
  const leiste = mkV3({ slug: 'adductor_slide', roles: ['accessory'], focus: 'leiste', body_region: 'hip', strength_pattern: null })
  const huefte = mkV3({ slug: 'clamshell', roles: ['accessory'], focus: 'huefte', body_region: 'hip', strength_pattern: null })
  const noRole = mkV3({ slug: 'adductor_squeeze', roles: ['warmup_mobility'], focus: 'leiste', body_region: 'hip', strength_pattern: null })
  const r = buildSwapPool(v3Input([cur, leiste, huefte, noRole], cur, 'accessory'))
  assert.deepEqual(r.alternatives.map(a => a.slug), ['adductor_slide'])
})
test('v3: schwerer Kraft-Slot → nur heavy_ok (statt Ebene/Intensität wie v2)', () => {
  const cur = mkV3({ slug: 'back_squat', strength_pattern: 'knee_dominant', heavy_ok: true })
  const ok = mkV3({ slug: 'lateral_squat', strength_pattern: 'knee_dominant', heavy_ok: true, movement_type: 'frontal', intensity_score: 4 })
  const notOk = mkV3({ slug: 'goblet_squat', strength_pattern: 'knee_dominant', heavy_ok: false, intensity_score: 8 })
  const heavy = buildSwapPool(v3Input([cur, ok, notOk], cur, 'lower_strength', 'knee_dominant', 'heavy'))
  assert.deepEqual(heavy.alternatives.map(a => a.slug), ['lateral_squat'])
  const normal = buildSwapPool(v3Input([cur, ok, notOk], cur, 'lower_strength', 'knee_dominant', 'normal'))
  assert.deepEqual(normal.alternatives.map(a => a.slug).sort(), ['goblet_squat', 'lateral_squat'])
})
test('v3: Band-Row erscheint hinter der Kurzhantel-Row (Lastklasse absteigend)', () => {
  const cur = mkV3({ slug: 'barbell_row', strength_pattern: 'pull_horizontal', load_class: 3 })
  const band = mkV3({ slug: 'a_band_row', strength_pattern: 'pull_horizontal', load_class: 1 })
  const db = mkV3({ slug: 'z_dumbbell_row', strength_pattern: 'pull_horizontal', load_class: 2 })
  const r = buildSwapPool(v3Input([cur, band, db], cur, 'upper_strength', 'pull_horizontal', 'normal'))
  assert.deepEqual(r.alternatives.map(a => a.slug), ['z_dumbbell_row', 'a_band_row'])
})
test('v3: Power-Block behält den power_type (Power Clean → ballistic, nicht Box Jump)', () => {
  const cur = mkV3({ slug: 'power_clean', roles: ['plyo'], category_slug: 'strength', power_type: 'ballistic', strength_pattern: null })
  const hang = mkV3({ slug: 'hang_clean', roles: ['plyo'], category_slug: 'strength', power_type: 'ballistic', strength_pattern: null })
  const box = mkV3({ slug: 'box_jump', roles: ['plyo'], category_slug: 'jumps', power_type: 'plyometric', strength_pattern: null })
  const r = buildSwapPool(v3Input([cur, hang, box], cur, 'plyo'))
  assert.deepEqual(r.alternatives.map(a => a.slug), ['hang_clean'])
})
test('v3: ohne Alternative mit gleichem Schlüssel fällt der Tausch auf die Rolle zurück', () => {
  const cur = mkV3({ slug: 'power_clean', roles: ['plyo'], category_slug: 'strength', power_type: 'ballistic', strength_pattern: null })
  const box = mkV3({ slug: 'box_jump', roles: ['plyo'], category_slug: 'jumps', power_type: 'plyometric', strength_pattern: null })
  const r = buildSwapPool(v3Input([cur, box], cur, 'plyo'))
  assert.deepEqual(r.alternatives.map(a => a.slug), ['box_jump'])
})
test('v3: Level-Grenze je Rolle (role_max_level) statt max_level', () => {
  const cur = mkV3({ slug: 'dumbbell_rdl', roles: ['kraft', 'accessory'], strength_pattern: 'hip_dominant' })
  const tooEasy = mkV3({ slug: 'glute_bridge', strength_pattern: 'hip_dominant', role_max_level: { kraft: 30 } })
  const fine = mkV3({ slug: 'kb_rdl', strength_pattern: 'hip_dominant', max_level: 30, role_max_level: { kraft: 80 } })
  const r = buildSwapPool(v3Input([cur, tooEasy, fine], cur, 'lower_strength', 'hip_dominant', 'normal'))
  assert.deepEqual(r.alternatives.map(a => a.slug), ['kb_rdl'])
})
test('v3: light_only scheidet am schweren Slot aus, im normalen nicht', () => {
  const cur = mkV3({ slug: 'back_squat', strength_pattern: 'knee_dominant', heavy_ok: true })
  const lo = mkV3({ slug: 'front_squat', strength_pattern: 'knee_dominant', heavy_ok: true })
  const exclusions = { blockedIds: new Set<string>(), lightOnlyIds: new Set([lo.id]), acute: false }
  const heavy = buildSwapPool({ ...v3Input([cur, lo], cur, 'lower_strength', 'knee_dominant', 'heavy'), injuryExclusions: exclusions })
  assert.equal(heavy.alternatives.length, 0)
  const normal = buildSwapPool({ ...v3Input([cur, lo], cur, 'lower_strength', 'knee_dominant', 'normal'), injuryExclusions: exclusions })
  assert.deepEqual(normal.alternatives.map(a => a.slug), ['front_squat'])
})

test('Ohne Ort-Zuordnung keine Alternative (18.12., 1000er-Limit auf Prod)', () => {
  const cur = withCat(mkEx({ slug: 'barbell_row', strength_pattern: 'pull_horizontal' }))
  const placed = withCat(mkEx({ slug: 'cable_row', strength_pattern: 'pull_horizontal' }))
  const unplaced = withCat(mkEx({ slug: 'seated_row', strength_pattern: 'pull_horizontal' }))
  const envByExercise = new EnvWithDefault([[unplaced.id, new Set<string>()]])
  const r = buildSwapPool({
    exercises: [cur, placed, unplaced], maps: mkMaps({ envByExercise }), sportGate: gate, dayEnvId: 'env_gym',
    blockTypeSlug: 'upper_strength', currentExercise: cur,
    assignedPattern: 'pull_horizontal', patternEmphasis: 'normal',
  })
  assert.deepEqual(r.alternatives.map(a => a.slug), ['cable_row'])
})
