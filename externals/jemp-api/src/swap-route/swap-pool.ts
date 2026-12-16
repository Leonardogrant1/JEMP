// Swap-Pool (Spec 2026-10-19 §2): exakt die Generator-Semantik — Worker-Code
// wird importiert und gebundelt, nie kopiert. Deploy-Kopplung beachten:
// Änderungen an v2/pool.ts oder v2/exercise-filter.ts brauchen API-Redeploy.
import { makeExerciseFilter, type ExerciseFilterMaps } from '../../../jemp-temporal-worker/src/plan-generation/v2/exercise-filter'
import { exerciseMatchesBlock, isCnsMicroDoseExercise, fillsStrengthSlot, matchesStrengthPattern, RUNNING_LANE_DRILL_SLUGS, STRENGTH_BLOCK_TYPES, STRENGTH_PATTERNS, type V2Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v2/pool'
import { effectiveRegion } from '../../../jemp-temporal-worker/src/plan-generation/taxonomy'
import type { InjuryExclusions } from '../../../jemp-temporal-worker/src/plan-generation/v2/injury-constraints'
import { fillsSlot, withinRoleLevel } from '../../../jemp-temporal-worker/src/plan-generation/v3/candidates'
import type { SlotSpec, V3Exercise } from '../../../jemp-temporal-worker/src/plan-generation/v3/types'

export type SwapPoolInput = {
  exercises: V2Exercise[]
  maps: ExerciseFilterMaps
  sportGate: (row: { id: string; is_sport_specific?: boolean | null }) => boolean
  dayEnvId: string | null
  blockTypeSlug: string
  currentExercise: V2Exercise
  assignedPattern: string | null
  patternEmphasis: 'heavy' | 'normal' | null
  /** Block-Emphasis (Finding 2, Review 01.11.): `heavy` wird oben nur aus
   *  Kraftmuster-Kontext abgeleitet (patterns.length > 0) — bei einem Plyo-
   *  Block (kein Pattern) bleibt `heavy` immer false, obwohl der Generator
   *  denselben "heavy lead"-Block über workout_plan_session_blocks.emphasis
   *  erkennt (siehe filterHeavyBlockPools im Worker). Ohne diese Spalte
   *  würde light_only unten nie am heavy-Plyo-Slot ausscheiden. Optional für
   *  Tests/Alt-Pläne ohne Emphasis-Spalte (NULL = kein zusätzliches Gate). */
  blockEmphasis?: 'heavy' | 'normal' | 'light' | null
  /** Session-Dedupe (QA 19.10.): Übungen, die in der Session schon verplant
   *  sind — nie als Alternative anbieten (die aktuelle Übung ist ohnehin
   *  drin und bleibt über den id-Check draußen). Optional für Tests. */
  excludeExerciseIds?: Set<string>
  /** Verletzungs-Constraints (Task 7): blockierte Übungen verschwinden aus
   *  dem Kandidatenpool — weder als Alternative noch als `locked` (derselbe
   *  `inGroup`-Gate speist beide Listen, siehe Review Focus 5). light_only
   *  bleibt sichtbar, scheidet aber an einem heavy-Slot aus (gleiche
   *  Semantik wie patternSlugWindow im Worker). Optional für Tests/Alt-Pläne
   *  ohne geladene Constraints. */
  injuryExclusions?: InjuryExclusions
  /** v3-Plan (Task 18): Slot aus swapSlotSpec + Katalog als V3Exercise (Rollen,
   *  heavy_ok, Fokus, Power-Typ, Lastklasse, Level je Rolle). Gesetzt ersetzt
   *  fillsSlot die Muster-, Region- und Tag-Prüfung, das Level-Gate läuft über
   *  withinRoleLevel statt max_level, sortiert wird zuerst nach Lastklasse.
   *  Ohne v3 bleibt alles wie bisher. */
  v3?: { spec: SlotSpec; byId: Map<string, V3Exercise> }
}
export type SwapPoolResult = {
  alternatives: V2Exercise[]
  locked: Array<{ exercise: V2Exercise; unlock_level: number }>
}

const LOCKED_LIMIT = 5

/** Region-Bindung (QA 19.10.): In den Nicht-Kraftblöcken ist der Block-Pool
 *  regionsübergreifend (Accessory = groin/hip/calf/ankle gemischt) — für den
 *  Generator gleichwertig besetzbar, beim manuellen Tausch aber falsch: Wer
 *  eine Wadenübung tauscht, erwartet Waden-Alternativen. Kandidaten müssen
 *  dieselbe effectiveRegion treffen wie die aktuelle Übung (dasselbe
 *  Gruppierungskriterium wie rotatedPoolWindow). Kraft bindet übers Pattern,
 *  Plyo über die Variante, Core bleibt frei (alles Rumpf, Ebenen-Sortierung
 *  priorisiert like-for-like). */
const REGION_BOUND_BLOCKS = new Set(['accessory', 'optional', 'warmup', 'cooldown'])

/** Warmup-Unterfamilie (QA 19.10.): Der Warmup-Pool mischt drei Rollen —
 *  CNS-Mikro-Dosis (A-Skips, Carioca), Mobility-Drills und Prep-Plyo (Leg
 *  Swings). Getauscht wird nur innerhalb der Rolle: Ein CNS-Drill gegen
 *  einen statischen Stretch würde die validator-erzwungene CNS-Dosis der
 *  Session aushebeln; umgekehrt flutete der full_body-Joker die Mobility-
 *  Swaps mit CNS-Drills. */
function warmupFamily(e: V2Exercise): 'cns' | 'mobility' | 'prep' {
  // Bahn-Drills (A-Skips & Co.) kommen seit 27.11. nicht mehr neu ins
  // Workout-Warmup, stehen aber in Bestandsplänen: als aktuelle Übung zählen
  // sie weiter zur CNS-Rolle, damit der Swap stationäre CNS-Drills anbietet.
  if (isCnsMicroDoseExercise(e) || RUNNING_LANE_DRILL_SLUGS.has(e.slug)) return 'cns'
  if (e.category_slug === 'mobility') return 'mobility'
  return 'prep'
}

/** Blockdefinition like-for-like aus der aktuellen Übung rekonstruieren —
 *  plyo-Variante ist nicht materialisiert (Spec §2): upper bleibt upper. */
function blockDefFor(blockTypeSlug: string, current: V2Exercise): any {
  if (blockTypeSlug === 'plyo') {
    return { block_type: 'plyo', variant: current.category_slug === 'upper_body_plyometrics' ? 'upper' : 'lower' }
  }
  if (STRENGTH_BLOCK_TYPES.has(blockTypeSlug)) {
    // Legacy 'push'/'pull' auf upper_strength, 'lower_body' auf lower_strength
    // ummünzen (Finding 2a) — exerciseMatchesBlock kennt diese Legacy-Slugs
    // nur über blockDef.variant als Pattern, nicht als Pattern-Liste. Die
    // eigentliche Einschränkung (push vs. pull, upper vs. lower) übernimmt
    // ohnehin resolvePatterns über die Patterns der aktuellen Übung.
    const mappedBlockType = blockTypeSlug === 'lower_body' ? 'lower_strength'
      : blockTypeSlug === 'push' || blockTypeSlug === 'pull' ? 'upper_strength'
      : blockTypeSlug
    // Pattern-Bindung läuft separat über matchesStrengthPattern — hier alle
    // Patterns erlauben, damit exerciseMatchesBlock nicht doppelt gated.
    return { block_type: mappedBlockType, variant: null, patterns: STRENGTH_PATTERNS.map((p) => ({ pattern: p })) }
  }
  return { block_type: blockTypeSlug, variant: null }
}

/** Pattern-Menge der Zeile: Spalte exakt, sonst alle Patterns, die die
 *  aktuelle Übung selbst erfüllt (Coarse-Fallback inklusive) — der bare
 *  BODY_REGION_TO_PATTERN-String ('push') matcht getaggte Kandidaten nie. */
function resolvePatterns(current: V2Exercise, assignedPattern: string | null): string[] {
  if (assignedPattern) return [assignedPattern]
  return STRENGTH_PATTERNS.filter((p) => matchesStrengthPattern(current, p))
}

/** Heavy like-for-like-Fallback für Alt-Pläne ohne pattern_emphasis-Spalte. */
function isHeavy(current: V2Exercise, patternEmphasis: string | null, blockTypeSlug: string): boolean {
  if (patternEmphasis) return patternEmphasis === 'heavy'
  const isStrengthBlock = STRENGTH_BLOCK_TYPES.has(blockTypeSlug)
  return isStrengthBlock && current.movement_type === 'sagittal' && (current.intensity_score ?? 5) >= 5
}

export function buildSwapPool(input: SwapPoolInput): SwapPoolResult {
  if (input.v3) return buildV3SwapPool(input, input.v3)
  const { exercises, maps, sportGate, dayEnvId, blockTypeSlug, currentExercise } = input
  const blockDef = blockDefFor(blockTypeSlug, currentExercise)
  const isStrengthBlock = STRENGTH_BLOCK_TYPES.has(blockTypeSlug)
  const patterns = isStrengthBlock
    ? resolvePatterns(currentExercise, input.assignedPattern)
    : []
  // Fail-closed (Review 20.10., C3): Eine Kraftblock-Zeile OHNE auflösbares
  // Pattern (assigned_pattern null UND Übung matcht kein Pattern, z. B. nach
  // Katalog-Umkategorisierung) darf nicht "ohne Einschränkung" tauschen —
  // das wäre genau der Coverage-Bruch, den die Bindung verhindert. Lieber
  // keine Alternativen als falsche.
  if (isStrengthBlock && patterns.length === 0) return { alternatives: [], locked: [] }
  const heavy = patterns.length > 0 && isHeavy(currentExercise, input.patternEmphasis, blockTypeSlug)
  const currentRegion = REGION_BOUND_BLOCKS.has(blockTypeSlug) ? effectiveRegion(currentExercise) : undefined

  const fullFilter = makeExerciseFilter(maps, dayEnvId)
  // Locked = alles außer Level: Filter-Klon ohne Level-Daten überspringt den Check.
  const noLevelFilter = makeExerciseFilter({ ...maps, hasLevelData: false }, dayEnvId)

  const inGroup = (e: V2Exercise): boolean => {
    if (e.id === currentExercise.id) return false
    if (input.excludeExerciseIds?.has(e.id)) return false
    if (input.injuryExclusions?.blockedIds.has(e.id)) return false
    if (!sportGate(e as any)) return false
    if (!exerciseMatchesBlock(e, blockDef)) return false
    if (blockTypeSlug === 'warmup' && warmupFamily(e) !== warmupFamily(currentExercise)) return false
    // full_body ist Joker in beide Richtungen (QA 19.10.: strikte Gleichheit
    // ließ groin-Warmups leer zurück) — Ganzkörper-Drills passen zu jeder
    // Region, nur Fremd-Region zu Fremd-Region bleibt verboten. Joker über
    // das ROHE body_region: effectiveRegion löst full_body zur Dominant-
    // Region auf (worlds_greatest_stretch → hip) und würde den Joker nie
    // zünden.
    if (currentRegion !== undefined) {
      const matches = effectiveRegion(e) === currentRegion
        || e.body_region === 'full_body' || currentExercise.body_region === 'full_body'
      if (!matches) return false
    }
    if (patterns.length > 0 && !patterns.some((p) => fillsStrengthSlot(e, p))) return false
    if (heavy && (e.movement_type !== 'sagittal' || (e.intensity_score ?? 5) < 5)) return false
    // Verletzungs-Constraint (Task 7, erweitert Finding 2): light_only raus,
    // wenn der Slot heavy ist — dieselbe Regel wie patternSlugWindow im
    // Worker (Task 5). `heavy` allein deckt nur Kraftblöcke ab (Pattern-
    // Kontext); ein heavy-Plyo-Lead-Block hat kein Pattern und würde sonst
    // durchrutschen — blockEmphasis greift genau da zusätzlich (gleiche
    // Semantik wie filterHeavyBlockPools im Worker).
    if ((heavy || input.blockEmphasis === 'heavy') && input.injuryExclusions?.lightOnlyIds.has(e.id)) return false
    return true
  }

  const alternatives = exercises
    .filter((e) => inGroup(e) && fullFilter(e as any))
    .sort((a, b) =>
      Number(b.movement_type === currentExercise.movement_type) - Number(a.movement_type === currentExercise.movement_type)
      || a.slug.localeCompare(b.slug))

  const altIds = new Set(alternatives.map((a) => a.id))
  const locked = !maps.hasLevelData ? [] : exercises
    .filter((e) => inGroup(e) && !altIds.has(e.id) && noLevelFilter(e as any))
    .map((e) => ({ exercise: e, unlock_level: e.min_level }))
    // nur ZU SCHWERE (User unter min_level) — zu leichte bleiben unsichtbar
    .filter(({ exercise }) => {
      const catId = ((exercise as any).categories as { id?: string } | null)?.id
      const level = catId ? maps.levelByCategoryId.get(catId) : undefined
      return level !== undefined && level < exercise.min_level
    })
    .sort((a, b) => a.unlock_level - b.unlock_level)
    .slice(0, LOCKED_LIMIT)

  return { alternatives, locked }
}

/** v3-Tausch (Task 18): dieselbe Slot-Semantik wie der Generator (fillsSlot),
 *  Ort/Equipment/Mindestlevel über den v2-Filter, Höchstlevel je Rolle über
 *  withinRoleLevel. Festes Kontingent (Power-Typ, Fokus, Ebene, Sprint-Typ)
 *  bleibt erhalten; gibt es dafür keine Alternative, fällt der Tausch wie der
 *  Generator auf die Rolle ohne Schlüssel zurück (Rückfall statt leerem Sheet). */
function buildV3SwapPool(input: SwapPoolInput, v3: NonNullable<SwapPoolInput['v3']>): SwapPoolResult {
  const strict = poolForSpec(input, v3, v3.spec)
  if (strict.alternatives.length > 0 || v3.spec.quotaKey === undefined) return strict
  const { dimension: _d, quotaKey: _k, ...relaxed } = v3.spec
  return poolForSpec(input, v3, relaxed)
}

function poolForSpec(input: SwapPoolInput, v3: NonNullable<SwapPoolInput['v3']>, spec: SlotSpec): SwapPoolResult {
  const { exercises, maps, sportGate, dayEnvId, currentExercise } = input
  // Ort, Equipment und Mindestlevel wie v2; das Höchstlevel prüft withinRoleLevel.
  const fullFilter = makeExerciseFilter(maps, dayEnvId, { ignoreMaxLevel: true })
  const noLevelFilter = makeExerciseFilter({ ...maps, hasLevelData: false }, dayEnvId)
  const heavySlot = spec.emphasis === 'heavy' || input.blockEmphasis === 'heavy'

  const inGroup = (e: V2Exercise): boolean => {
    if (e.id === currentExercise.id) return false
    if (input.excludeExerciseIds?.has(e.id)) return false
    if (input.injuryExclusions?.blockedIds.has(e.id)) return false
    if (!sportGate(e as any)) return false
    const ex = v3.byId.get(e.id)
    // Fail-closed: ohne v3-Daten keine Alternative.
    if (!ex) return false
    const lightOnly = ex.light_only || (input.injuryExclusions?.lightOnlyIds.has(e.id) ?? false)
    if (heavySlot && lightOnly) return false
    return fillsSlot({ ...ex, light_only: lightOnly }, spec)
  }
  const loadClass = (e: V2Exercise) => v3.byId.get(e.id)?.load_class ?? 1

  const alternatives = exercises
    .filter((e) => inGroup(e) && fullFilter(e as any) && withinRoleLevel(v3.byId.get(e.id)!, spec.role, v3.byId.get(e.id)!.user_level))
    .sort((a, b) =>
      loadClass(b) - loadClass(a)
      || Number(b.movement_type === currentExercise.movement_type) - Number(a.movement_type === currentExercise.movement_type)
      || a.slug.localeCompare(b.slug))

  // Locked wie v2: nur Übungen, die allein am Mindestlevel scheitern.
  const altIds = new Set(alternatives.map((a) => a.id))
  const locked = !maps.hasLevelData ? [] : exercises
    .filter((e) => inGroup(e) && !altIds.has(e.id) && noLevelFilter(e as any))
    .map((e) => ({ exercise: e, unlock_level: e.min_level }))
    .filter(({ exercise }) => {
      const level = v3.byId.get(exercise.id)!.user_level
      return level !== null && level < exercise.min_level
    })
    .sort((a, b) => a.unlock_level - b.unlock_level)
    .slice(0, LOCKED_LIMIT)

  return { alternatives, locked }
}
