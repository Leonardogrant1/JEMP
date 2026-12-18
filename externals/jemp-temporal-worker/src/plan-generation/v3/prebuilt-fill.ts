// Generator v3: Sprint-, Konditions- und Mobility-Sessions auffüllen (18.12.).
// Dieselbe Zeitschätzung wie die Trainingseinheiten (duration.ts).
// - Sprint: bis mind. 80 % der Zielzeit, nie mit zusätzlichen Sprints —
//   Prophylaxe (Hamstrings, Waden, Adduktoren, Tibialis) → Core → Mobility.
// - Kondition und Mobility: innerhalb ihrer Art (Runden bzw. Hauptteil-Übungen).
// Pure, ohne Mutation der Eingabe.
import { applyDosingRules, dosableInBlock, type DosingContext } from '../v2/apply-dosing'
import type { PlannedSessionLike } from '../v2/build-speed-session'
import { dosingModeFor } from '../v2/run-session-v2'
import type { PlacedDay } from '../week-layout'
import type { V2Exercise } from '../v2/pool'
import { withinRoleLevel } from './candidates'
import { sessionMinutes, type DurationMeta } from './duration'
import { FILL_RANGE } from './fill'
import type { ExerciseRole, V3Exercise } from './types'

export type PrebuiltFill = {
  dosing: DosingContext
  meta: DurationMeta
  /** Übungen der Kraft-Tage derselben Woche: nur, wenn nichts anderes passt. */
  avoidSlugs: Set<string>
}

export const SPEED_FILL_RANGE = { min: 0.8, max: 1.05 }

type Row = PlannedSessionLike['blocks'][number]['exercises'][number]

const TIBIALIS = /tibialis/

/** Reihenfolge der Sprint-Ergänzungen: Prophylaxe → Core → Mobility (je höchstens einmal). */
const SPEED_STEPS: Array<{ role: ExerciseRole; block: 'accessory' | 'core' | 'cooldown'; fits: (e: V3Exercise) => boolean }> = [
  { role: 'accessory', block: 'accessory', fits: (e) => e.focus === 'hamstring' },
  { role: 'accessory', block: 'accessory', fits: (e) => e.focus === 'wade' && !TIBIALIS.test(e.slug) },
  { role: 'accessory', block: 'accessory', fits: (e) => e.focus === 'leiste' },
  { role: 'accessory', block: 'accessory', fits: (e) => TIBIALIS.test(e.slug) },
  { role: 'core', block: 'core', fits: () => true },
  { role: 'core', block: 'core', fits: () => true },
  { role: 'cooldown', block: 'cooldown', fits: (e) => e.mobility_type !== 'dynamic' },
  { role: 'cooldown', block: 'cooldown', fits: (e) => e.mobility_type !== 'dynamic' },
]

const minutesOf = (s: PlannedSessionLike, meta: DurationMeta) => sessionMinutes(s.blocks, meta)
const withMinutes = (s: PlannedSessionLike, meta: DurationMeta): PlannedSessionLike =>
  ({ ...s, estimated_duration_minutes: minutesOf(s, meta) })

const baseRow = (slug: string): Row => ({
  exercise_slug: slug, order_index: 0, notes: '', target_sets: 1, target_reps_min: -1, target_reps_max: -1,
  target_duration_seconds: -1, target_distance_meters: -1, target_rest_seconds: 0,
  target_load_type: 'bodyweight', target_load_value: -1,
})

/** Zeile in den Block legen; fehlt er, kommt er vor das Cool-down. */
function withRow(session: PlannedSessionLike, blockType: string, row: Row): PlannedSessionLike {
  const blocks = session.blocks.map((b) => ({ ...b, exercises: [...b.exercises] }))
  let block = blocks.find((b) => b.block_type === blockType)
  if (!block) {
    block = { block_type: blockType, order_index: 0, focused_category_slug: 'strength', exercises: [] }
    const cooldown = blocks.findIndex((b) => b.block_type === 'cooldown')
    blocks.splice(cooldown === -1 ? blocks.length : cooldown, 0, block)
  }
  block.exercises.push({ ...row, order_index: block.exercises.length })
  return { ...session, blocks: blocks.map((b, i) => ({ ...b, order_index: i })) }
}

export function fillSpeedSession(
  session: PlannedSessionLike,
  input: PrebuiltFill & { day: PlacedDay; pool: V3Exercise[]; order: (p: V2Exercise[]) => V2Exercise[] },
): PlannedSessionLike {
  const target = input.day.minutes
  const mode = dosingModeFor(input.day)
  let current = withMinutes(session, input.meta)
  for (const step of SPEED_STEPS) {
    if (current.estimated_duration_minutes >= target * SPEED_FILL_RANGE.min) break
    const inSession = new Set(current.blocks.flatMap((b) => b.exercises.map((e) => e.exercise_slug)))
    const cands = input.pool.filter((e) => (e.roles ?? []).includes(step.role) && step.fits(e)
      && !inSession.has(e.slug) && withinRoleLevel(e, step.role, e.user_level ?? null)
      && (step.block === 'cooldown' || (!!input.dosing.exercises[e.slug] && dosableInBlock(input.dosing.exercises[e.slug], step.block, input.dosing))))
    const ordered = input.order(cands) as V3Exercise[]
    const pick = ordered.find((e) => !input.avoidSlugs.has(e.slug)) ?? ordered[0]
    if (!pick) continue
    let row = baseRow(pick.slug)
    if (step.block === 'cooldown') {
      row = pick.measurement_type === 'duration' ? { ...row, target_duration_seconds: 45 } : { ...row, target_reps_min: 8, target_reps_max: 10 }
    } else {
      // Dosierung wie im Training (Regel, Stufe aus der Historie, Schnappschuss für die Neu-Auflösung).
      const temp = [{ block_type: step.block, exercises: [{ ...row }] }]
      applyDosingRules(temp, input.dosing, mode)
      row = temp[0].exercises[0]
    }
    const next = withMinutes(withRow(current, step.block, row), input.meta)
    if (next.estimated_duration_minutes <= target * SPEED_FILL_RANGE.max) current = next
  }
  return current
}

/** Höchstens 5 Runden im Rundenformat (3 min / 1 min), sonst höchstens doppelt so viele wie geplant. */
const ROUNDS_FORMAT_MAX = 5

/** Kondition innerhalb ihrer Art: Stationen reihum eine Runde mehr. Ein Dauerlauf
 *  (eine Zeile, eine Runde) bleibt — sein Deckel ist Absicht. */
export function fillConditioningSession(session: PlannedSessionLike, target: number, meta: DurationMeta): PlannedSessionLike {
  let current = withMinutes(session, meta)
  const idx = current.blocks.findIndex((b) => b.block_type === 'conditioning')
  if (idx === -1) return current
  const baseRows = current.blocks[idx].exercises
  const continuous = baseRows.length === 1 && (baseRows[0].target_rounds ?? 1) <= 1
  if (continuous) return current
  const roundsFormat = current.name.includes('Rounds')
  const cap = (i: number) => roundsFormat ? Infinity : (baseRows[i].target_rounds ?? 1) * 2
  const totalRounds = (rows: Row[]) => rows.reduce((n, r) => n + (r.target_rounds ?? 1), 0)
  let blocked = 0
  for (let i = 0; current.estimated_duration_minutes < target * FILL_RANGE.min && blocked < baseRows.length; i = (i + 1) % baseRows.length) {
    const rows = current.blocks[idx].exercises
    const rounds = rows[i].target_rounds ?? 1
    if (rounds + 1 > cap(i) || (roundsFormat && totalRounds(rows) + 1 > ROUNDS_FORMAT_MAX)) { blocked++; continue }
    const nextRows = rows.map((r, j) => (j === i ? { ...r, target_rounds: rounds + 1 } : r))
    const next = withMinutes({ ...current, blocks: current.blocks.map((b, j) => (j === idx ? { ...b, exercises: nextRows } : b)) }, meta)
    if (next.estimated_duration_minutes > target * FILL_RANGE.max) { blocked++; continue }
    current = next
    blocked = 0
  }
  return current
}

/** Mobility innerhalb ihrer Art: Hauptteil um je eine Übung erweitern, bis 90 %
 *  erreicht sind (nie über 105 %, höchstens 4 zusätzliche). */
export function fillMobilitySession(
  build: (extraMain: number) => PlannedSessionLike | null,
  target: number,
  meta: DurationMeta,
): PlannedSessionLike | null {
  const first = build(0)
  if (!first) return null
  let current = withMinutes(first, meta)
  for (let extra = 1; extra <= 4 && current.estimated_duration_minutes < target * FILL_RANGE.min; extra++) {
    const built = build(extra)
    if (!built) break
    const next = withMinutes(built, meta)
    if (next.estimated_duration_minutes > target * FILL_RANGE.max || next.estimated_duration_minutes <= current.estimated_duration_minutes) break
    current = next
  }
  return current
}
